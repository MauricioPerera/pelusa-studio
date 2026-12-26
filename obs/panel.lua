-- Character snapshots go to disk. Live device information travels only in
-- the private pipes and is independent of the scene's transparent renderer.
return function(dir, start, library, show, inputs)
    local obs = obslua
    local worker, tail, next_start, last_byte = nil, "", 0, 0
    local previous, retry_save = nil, 0
    local snapshot = dir .. "panel-state.json"
    local dock = {}

    function dock.close()
        if worker then worker.close() end
        worker, tail, previous = nil, "", nil
        inputs.resetPanel()
    end

    function dock.poll(t)
        if not worker then
            if t < next_start then return end
            worker = start(dir, {}, "panel")
            if not worker then
                next_start = t + 12000
                obs.script_log(obs.LOG_WARNING, "Pelusa · No se pudo iniciar el panel de personajes.")
                return
            end
            last_byte = t
        end
        local chunk = worker.read()
        if not chunk or t-last_byte > 15000 then
            dock.close()
            next_start = t + 2500
            return
        end
        if chunk == "" then inputs.publish(worker,t); return end
        last_byte = t
        local text = tail .. chunk
        for line in text:gmatch("([^\n]+)\n") do
            local id = line:match("^PICK ([a-z0-9%-]+)$")
            if id == "pelusa" or id == "miso" or (id and library.available(id)) then
                show(id)
            elseif line:match("^OK user%-") then
                library.imported(line)
            elseif line == "!ack" then
                worker.ack()
            elseif line == "READY" then
                previous = nil
                obs.script_log(obs.LOG_INFO, "Pelusa · Panel de personajes disponible")
            else
                inputs.command(line,t)
            end
        end
        tail = text:match("([^\n]*)$") or ""
        if #tail > 1024 then tail = "" end
        inputs.publish(worker,t)
    end

    function dock.publish(t, id, status)
        if not worker or t < retry_save then return end
        local key = id .. "/" .. status .. "/" .. library.count()
        if key == previous then return end
        local data = obs.obs_data_create()
        obs.obs_data_set_string(data, "character", id)
        obs.obs_data_set_string(data, "status", status)
        library.save(data)
        local ok = obs.obs_data_save_json_safe(data, snapshot, "tmp", nil)
        obs.obs_data_release(data)
        if ok then
            previous = key
        else
            retry_save = t + 5000
            obs.script_log(obs.LOG_WARNING, "Pelusa · No se pudo actualizar el catálogo del panel.")
        end
    end
    return dock
end
