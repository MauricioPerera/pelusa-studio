-- Saved collection entries contain only a display name and an opaque ID.
-- PNGs and the validated layout stay in the controller's local library.
local obs = obslua
local function library(dir, start, show)
    local order, names, recent = {}, {}, nil
    local path, choice, job, buffer, started = "", "", nil, "", 0
    local lib, issue = {}, nil

    local function warn(msg)
        issue = msg
        obs.script_log(obs.LOG_WARNING, "Pelusa Studio · " .. msg)
    end

    local function valid(id)
        return type(id) == "string" and #id == 37 and id:match("^user%-%x+$")
            and obs.os_file_exists(dir .. "library\\" .. id .. ".json")
    end

    local function remember(id, name)
        if not valid(id) or name == "" or name:find("%c") then return false end
        if not names[id] then order[#order+1] = id end
        names[id] = name
        return true
    end

    function lib.load(s)
        local entries = obs.obs_data_get_array(s, "library")
        if entries then
            for i=0,obs.obs_data_array_count(entries)-1 do
                local entry = obs.obs_data_array_item(entries,i)
                remember(obs.obs_data_get_string(entry,"id"),obs.obs_data_get_string(entry,"name"))
                obs.obs_data_release(entry)
            end
            obs.obs_data_array_release(entries)
        end
        local last = obs.obs_data_get_string(s, "recent_user")
        recent = names[last] and last or order[#order]
    end

    function lib.save(s)
        local array = obs.obs_data_array_create()
        for _,id in ipairs(order) do
            local entry = obs.obs_data_create()
            obs.obs_data_set_string(entry, "id", id)
            obs.obs_data_set_string(entry, "name", names[id])
            obs.obs_data_array_push_back(array,entry)
            obs.obs_data_release(entry)
        end
        obs.obs_data_set_array(s,"library",array)
        obs.obs_data_array_release(array)
        obs.obs_data_set_string(s,"recent_user",recent or "")
    end

    function lib.update(s)
        path = obs.obs_data_get_string(s,"avatar_file")
        choice = obs.obs_data_get_string(s,"user_choice")
    end

    function lib.name(id) return names[id] end
    function lib.available(id) return names[id] and valid(id) end
    function lib.count() return #order end
    function lib.has_any() return #order > 0 end
    function lib.last() return recent end
    function lib.selected(id) if names[id] then recent = id end end
    function lib.next(id)
        if id == "pelusa" then return "miso" end
        if id == "miso" then return order[1] or "pelusa" end
        for i,v in ipairs(order) do
            if v == id then return order[i+1] or "pelusa" end
        end
        return "pelusa"
    end

    function lib.close()
        if job then job.close() end
        job, buffer = nil, ""
    end

    function lib.imported(line)
        local id, name = line:match("^OK (user%-%x+) (.+)$")
        if not id or not remember(id,name) then
            warn(line:match("^ERROR (.+)") or "Paquete no válido. La selección anterior se conserva.")
            return
        end
        issue = nil
        show(id)
        obs.script_log(obs.LOG_INFO,"Pelusa Studio · Personaje disponible · " .. name)
    end

    function lib.poll(t)
        if not job then return end
        local chunk = job.read()
        if not chunk or t-started > 60000 or #buffer > 2048 then
            lib.close()
            warn("No se pudo completar la importación. Comprueba el archivo y vuelve a intentarlo.")
            return
        end
        buffer = buffer .. chunk
        local line = buffer:match("^([^\r\n]+)[\r\n]")
        if not line then return end
        lib.close()
        lib.imported(line)
    end

    local function import()
        if job then warn("Hay una importación en curso."); return false end
        if path == "" then warn("Elige un ZIP o avatar.json en Archivo de personaje."); return false end
        if not obs.os_file_exists(dir .. "local.html") then
            warn("Falta el visor local. Revisa la carpeta del script.")
            return false
        end
        issue = nil
        started = obs.os_gettime_ns() / 1000000
        job = start(dir, {path}, "library")
        if not job then warn("No se pudo iniciar el importador local.") end
        return false
    end

    local function fill(list)
        obs.obs_property_list_clear(list)
        local label = recent and "Último · " .. names[recent] or "Sin personajes importados"
        if job then label = "Importando… actualiza en unos segundos"
        elseif issue then label = "Error · " .. issue end
        obs.obs_property_list_add_string(list,label,"")
        local seen = {}
        for _,id in ipairs(order) do
            local name = names[id]
            seen[name] = (seen[name] or 0) + 1
            local label = seen[name] == 1 and name or (name .. " (" .. seen[name] .. ")")
            obs.obs_property_list_add_string(list,label,id)
        end
    end

    function lib.properties(props)
        local list = obs.obs_properties_add_list(props,"user_choice","Mis personajes",
            obs.OBS_COMBO_TYPE_LIST,obs.OBS_COMBO_FORMAT_STRING)
        fill(list)
        obs.obs_properties_add_button(props,"show_user","Mostrar selección",function()
            show(names[choice] and choice or "recent")
            return false
        end)
        obs.obs_properties_add_path(props,"avatar_file","Archivo de personaje",obs.OBS_PATH_FILE,
            "Personaje de Pelusa Studio (*.zip avatar.json);;ZIP (*.zip);;Plantilla (avatar.json)",nil)
        obs.obs_properties_add_button(props,"import_user","Importar y mostrar",import)
        obs.obs_properties_add_button(props,"refresh_users","Actualizar lista",function(p)
            fill(obs.obs_properties_get(p,"user_choice"))
            return true
        end)
    end
    return lib
end
return library
