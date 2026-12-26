local obs = obslua
local dir = script_path():gsub("/", "\\")
local start = dofile(dir .. "pipe.lua")
local local_page = (dir .. "local.html"):gsub("\\","/")
local library
local url = "https://mauricioperera.github.io/pelusa-studio/obs.html"
local legacy_url = url .. "?avatar=pelusa"
local cfg, child, tail, next_start, last_byte = nil, nil, "", 0, 0
local exiting, last_notice = false, ""
local character, changed, last_frame, last_frame_at = "pelusa", true, nil, 0
local next_preview, next_upgrade = 0, 0
local neutral = "[0,1,0,0,0,0,0,0,0,0,null,null]"
local resting = '{"frame":"[\\"pelusa\\",' .. neutral .. ',' .. neutral .. ']"}'

local function now()
    return obs.os_gettime_ns() / 1000000
end

local function notice(s)
    if s ~= last_notice then
        obs.script_log(obs.LOG_INFO, "Pelusa · " .. s)
        last_notice = s
    end
end

-- Deliver the event directly to just this browser source. Do not broadcast
-- motion to other widgets or give the controller any OBS credentials.
local function emit(source, payload)
    local handler = obs.obs_source_get_proc_handler(source)
    if not handler then return false end
    local data = obs.calldata_create()
    obs.calldata_set_string(data, "eventName", "pelusaStudioMotionV1")
    obs.calldata_set_string(data, "jsonString", payload)
    local ok = obs.proc_handler_call(handler, "javascript_event", data)
    obs.calldata_destroy(data)
    return ok
end

-- A custom rig reuses the same motion as Pelusa. Pass only an ID from
-- the local catalog, never the path, name, or contents of the package.
local function draw(source, frame)
    if character == "miso" then
        frame = frame:gsub("pelusa", "miso", 1)
    elseif library.name(character) then
        frame = '{"avatar":"' .. character .. '",' .. frame:sub(2)
    end
    return emit(source,frame)
end

local function source_url(source)
    if not source or obs.obs_source_get_id(source) ~= "browser_source" then return nil end
    local settings = obs.obs_source_get_settings(source)
    local address
    if obs.obs_data_get_bool(settings,"is_local_file") then
        local file = obs.obs_data_get_string(settings,"local_file"):gsub("\\","/")
        if file == local_page then address = local_page end
    else
        address = obs.obs_data_get_string(settings,"url")
    end
    obs.obs_data_release(settings)
    return address
end

local function select_character(id)
    if exiting then return end
    if id == "toggle" then id = library.next(character) end
    if id == "recent" then id = library.last() end
    if id ~= "pelusa" and id ~= "miso" and not library.name(id) then
        notice("importa primero un ZIP o avatar.json en Herramientas → Scripts")
        return
    end
    changed = true
    if character == id then return end
    character = id
    library.selected(id)
    notice("personaje seleccionado · " .. (library.name(id) or (id == "miso" and "Miso" or "Pelusa")))
    obs.obs_frontend_save()
end

library = dofile(dir .. "library.lua")(dir, start, select_character)
local inputs = dofile(dir .. "settings.lua")
local dock = dofile(dir .. "panel.lua")(dir, start, library, select_character, inputs)

local function stop(source)
    if not child then return end
    child.close()
    inputs.reset()
    child, tail, last_frame, next_preview = nil, "", nil, 0
    local address = not exiting and source_url(source)
    if address == url or address == local_page then emit(source, '{"frame":"idle"}') end
    notice("seguimiento detenido")
    next_start = now() + 950
end

local function display(source, t)
    local address = source_url(source)
    local active = obs.obs_source_active(source)
    local recognized = address == legacy_url or address == url or address == local_page
    dock.publish(t, character, not recognized and "missing" or (active and "ready" or "hidden"))
    local bundled = (address == legacy_url or address == url) and obs.os_file_exists(dir .. "local.html")
    if address == legacy_url or (address == url and bundled) then
        -- The bundled viewer understands expressions even if the published
        -- web viewer predates them. Only upgrade the named Pelusa source.
        if t < next_upgrade then return end
        next_upgrade = t + 1000
        local patch = obs.obs_data_create()
        obs.obs_data_set_string(patch, "url", url)
        if bundled then
            obs.obs_data_set_bool(patch,"is_local_file",true)
            obs.obs_data_set_string(patch,"local_file",local_page)
        end
        obs.obs_source_update(source, patch)
        obs.obs_data_release(patch)
        obs.obs_frontend_save()
        return
    end
    if not recognized or (cfg.visible and not active) then
        return false
    end
    -- Set the initial mode while Edge starts. Resend the latest pose on a
    -- switch even during silence, when the next pose may be 450 ms away.
    if changed or (not last_frame and t >= next_preview) then
        draw(source, (last_frame and t-last_frame_at < 1200) and last_frame or resting)
        changed, next_preview = false, t + 200
    end
    return inputs.enabled()
end

local function track(source, t, live)
    -- With the settings view open, allow enumeration while the scene is
    -- hidden. Capture always follows the source visibility policy.
    if not live and not inputs.monitor then stop(source); return end
    if not child then
        if t < next_start then return end
        child = start(dir, {})
        if not child then
                notice("no se pudo abrir el controlador local. Comprueba que extrajiste toda la carpeta app.")
            next_start = t + 8000
            return
        end
        last_byte = t
        notice("iniciando el controlador")
    end
    inputs.sync(child,live)
    local chunk = child.read()
    if not chunk or t-last_byte > 14000 then
        stop(source)
        notice("controlador desconectado. Se volverá a intentar.")
        next_start = t + 5500
        return
    end
    if chunk == "" then return end
    last_byte = t
    local text = tail .. chunk
    local latest = nil
    for line in text:gmatch("([^\n]+)\n") do
        if line == "!ack" then
            child.ack()
        elseif line:sub(1,10) == '{"frame":"' and #line <= 1400 then
            latest = line
        elseif line:sub(1,1) == "!" then
            local kind, state = line:match("^!(%a+) (%a+)")
            if kind == "audio" or kind == "video" then
                inputs.status(kind,state)
                local device = kind == "audio" and "Micrófono" or "Cámara"
                local messages = {starting="iniciando",ready="en uso", missing="no encontrado", unavailable="en uso por otra aplicación o sin acceso",
                    disconnected="desconectado", permission="acceso denegado", nohands="sin seguimiento de manos",
                    timeout="tiempo de espera agotado", processor="error al procesar la señal"}
                notice(device .. " · " .. (messages[state] or state))
            elseif kind == "error" then
                notice("error al cargar el motor local de voz y cámara")
            else
                inputs.telemetry(line)
            end
        end
    end
    tail = text:match("([^\n]*)$") or ""
    if #tail > 24000 then tail = "" end
    if not live then last_frame = nil; return end
    if latest then last_frame, last_frame_at = latest, t end
    if latest and not draw(source,latest) then
        stop(source)
        notice("la fuente no acepta eventos de OBS Browser")
        next_start = t + 8000
    end
end

local function tick()
    if exiting then return end
    local t = now()
    library.poll(t)
    dock.poll(t)
    if not cfg or not cfg.enabled then
        dock.publish(t, character, "paused")
        track(nil,t,false)
        return
    end
    local source = obs.obs_get_source_by_name(cfg.source)
    if source then
        track(source,t,display(source,t) or false)
        obs.obs_source_release(source)
    else
        dock.publish(t, character, "missing")
        track(nil,t,false)
    end
end

local function restart()
    if cfg then
        local source = obs.obs_get_source_by_name(cfg.source)
        stop(source)
        if source then obs.obs_source_release(source) end
    end
    return false
end

local function shutdown()
    if exiting then return end
    exiting = true
    obs.timer_remove(tick)
    dock.close()
    library.close()
    stop(nil)
end

local function event(e)
    if e == obs.OBS_FRONTEND_EVENT_SCRIPTING_SHUTDOWN or e == obs.OBS_FRONTEND_EVENT_EXIT then shutdown() end
end

function script_description()
    return "<b>Pelusa Studio</b><br>Activa <b>Iniciar con OBS</b> y elige los dispositivos en " ..
        "<b>Personajes → Voz y cámara</b>. Para conectar el panel por primera vez, abre " ..
        "<b>Configurar OBS.html</b> en la carpeta del ZIP. Los archivos se guardan en este equipo."
end

function script_defaults(s)
    obs.obs_data_set_default_bool(s, "enabled", false)
    obs.obs_data_set_default_bool(s, "visible", true)
    obs.obs_data_set_default_bool(s, "audio", false)
    obs.obs_data_set_default_bool(s, "video", false)
    obs.obs_data_set_default_bool(s, "hands", true)
    obs.obs_data_set_default_string(s, "character", "pelusa")
    obs.obs_data_set_default_string(s, "source", "Pelusa · Web")
    obs.obs_data_set_default_string(s, "mic", "")
    obs.obs_data_set_default_string(s, "cam", "")
    obs.obs_data_set_default_int(s, "level", 50)
end

function script_properties()
    local props = obs.obs_properties_create()
    obs.obs_properties_add_button(props, "show_pelusa", "Mostrar a Pelusa", function()
        select_character("pelusa")
        return false
    end)
    obs.obs_properties_add_button(props, "show_miso", "Mostrar a Miso", function()
        select_character("miso")
        return false
    end)
    library.properties(props)
    obs.obs_properties_add_bool(props, "enabled", "Iniciar con OBS")
    obs.obs_properties_add_bool(props, "visible", "Solo mientras se muestre la fuente")
    obs.obs_properties_add_text(props, "source", "Fuente de navegador", obs.OBS_TEXT_DEFAULT)
    obs.obs_properties_add_bool(props, "audio", "Activar micrófono")
    obs.obs_properties_add_text(props, "mic", "Nombre del micrófono", obs.OBS_TEXT_DEFAULT)
    obs.obs_properties_add_int_slider(props, "level", "Sensibilidad (%)", 0, 100, 1)
    obs.obs_properties_add_bool(props, "video", "Activar cámara")
    obs.obs_properties_add_text(props, "cam", "Nombre de la cámara", obs.OBS_TEXT_DEFAULT)
    obs.obs_properties_add_bool(props, "hands", "Seguimiento de manos")
    obs.obs_properties_add_button(props, "restart", "Reiniciar seguimiento", restart)
    return props
end

function script_update(s)
    library.update(s)
    inputs.load(s)
    local next_cfg = {
        enabled=obs.obs_data_get_bool(s,"enabled"),
        visible=obs.obs_data_get_bool(s,"visible"),
        source=obs.obs_data_get_string(s,"source")
    }
    if cfg then
        for k,v in pairs(next_cfg) do
            if cfg[k] ~= v then restart(); break end
        end
    end
    cfg = next_cfg
end

local shortcuts = {
    {action="pelusa", label="Mostrar a Pelusa", key="OBS_KEY_F7"},
    {action="miso", label="Mostrar a Miso", key="OBS_KEY_F8"},
    {action="toggle", label="Siguiente personaje", key="OBS_KEY_F9"},
    {action="recent", label="Último personaje personalizado", key="OBS_KEY_F10"}
}

local function register_shortcut(s, binding)
    local name = "pelusa_studio." .. binding.action
    binding.name = name
    binding.id = obs.obs_hotkey_register_frontend(name, "Pelusa Studio · " .. binding.label,
        function(pressed) if pressed then select_character(binding.action) end end)
    local keys = obs.obs_data_get_array(s, name)
    if not keys then
        keys = obs.obs_data_array_create()
        local key = obs.obs_data_create()
        obs.obs_data_set_bool(key, "control", true)
        obs.obs_data_set_bool(key, "shift", true)
        obs.obs_data_set_string(key, "key", binding.key)
        obs.obs_data_array_push_back(keys, key)
        obs.obs_data_release(key)
    end
    obs.obs_hotkey_load(binding.id, keys)
    obs.obs_data_array_release(keys)
end

function script_save(s)
    obs.obs_data_set_string(s, "character", character)
    inputs.save(s)
    library.save(s)
    for _,binding in ipairs(shortcuts) do
        if binding.id then
            local keys = obs.obs_hotkey_save(binding.id)
            if keys then
                obs.obs_data_set_array(s, binding.name, keys)
                obs.obs_data_array_release(keys)
            end
        end
    end
end

function script_load(s)
    exiting = false
    library.load(s)
    local id = obs.obs_data_get_string(s,"character")
    character = (id == "miso" or library.name(id)) and id or "pelusa"
    for _,binding in ipairs(shortcuts) do register_shortcut(s, binding) end
    script_update(s)
    obs.obs_frontend_add_event_callback(event)
    obs.timer_add(tick, 30)
end

function script_unload()
    shutdown()
end
