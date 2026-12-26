-- OBS owns the preferences. Both the script properties and the dock use the
-- same fields. Device lists, live state and dB samples stay in memory.
local obs = obslua
local M = {monitor=false}
local audio, video, hands, mic, camera, level, micSlot, camSlot
local state = {audio="idle", video="idle"}
local capture, scan, saveAt = false, 0, nil
local pending, dirty, devices, listPending, meter = true, true, nil, false, nil
local profiles, revision, undo = {}, 1, nil
local defaultLevel = 50
local cameras, camRevision, head, eyeLeft, eyeRight = {}, 1, 100, 100, 100
local center, face, preferFace = 0, nil, false
local expressions = {}
local ranges = {smile=13, jaw=10, pucker=14, browdown=10, browleft=9, browright=9, puff=12, sad=10, tongue=22}

-- Edge creates new device IDs for every capture session. Use the same
-- label and occurrence number that the input picker uses to reconnect.
local function identity(name,slot)
    return tostring(slot) .. ":" .. name:match("^%s*(.-)%s*$"):lower()
end

local function profile()
    return profiles[identity(mic,micSlot)]
end

local function put(name,slot,value,calibrated)
    if not name:find("%S") or name:find("%c") or #name > 960 or slot < 1 or slot > 4096 then return end
    if value < 0 or value > 100 then return end
    if calibrated and (calibrated < 0 or calibrated > 100) then calibrated = nil end
    profiles[identity(name,slot)] = {name=name,slot=slot,level=value,calibrated=calibrated}
end

local function read_entries(s,key,read)
    local entries = obs.obs_data_get_array(s,key)
    if not entries then return false end
    for i=0,obs.obs_data_array_count(entries)-1 do
        local row = obs.obs_data_array_item(entries,i)
        read(obs.obs_data_get_string(row,"name"),tonumber(obs.obs_data_get_int(row,"slot")),row)
        obs.obs_data_release(row)
    end
    obs.obs_data_array_release(entries)
    return true
end

local function write_entries(s,field,items,write)
    local entries = obs.obs_data_array_create()
    local keys = {}
    for key in pairs(items) do keys[#keys+1] = key end
    table.sort(keys)
    for _,key in ipairs(keys) do
        local p = items[key]
        local row = obs.obs_data_create()
        obs.obs_data_set_string(row,"name",p.name)
        if p.slot then obs.obs_data_set_int(row,"slot",p.slot) end
        write(row,p)
        obs.obs_data_array_push_back(entries,row)
        obs.obs_data_release(row)
    end
    obs.obs_data_set_array(s,field,entries)
    obs.obs_data_array_release(entries)
end

local function expression_valid(name,gain,rest,peak,assist)
    return ranges[name] and gain >= 0 and gain <= 200 and gain % 5 == 0 and rest >= 0 and peak <= 100 and
        ((rest == 0 and peak == 0) or peak-rest >= ranges[name]) and
        (assist == 0 or (assist == 1 and (name == "browleft" or name == "browright")))
end

local function load_expressions(row)
    local list = {}
    read_entries(row,"expressions",function(name,_,entry)
        local function get(key) return tonumber(obs.obs_data_get_int(entry,key)) end
        local gain, rest, peak, assist = get("gain"), get("rest"), get("peak"), get("assist")
        if expression_valid(name,gain,rest,peak,assist) then
            list[name] = {name=name,gain=gain,rest=rest,peak=peak,assist=assist}
        end
    end)
    return list
end

local function write_expressions(obj,list)
    if not list or not next(list) then return end
    write_entries(obj,"expressions",list,function(row,p)
        for _,k in ipairs({"gain","rest","peak","assist"}) do obs.obs_data_set_int(row,k,p[k]) end
    end)
end

local function remember_camera(t)
    cameras[identity(camera,camSlot)] = {
        name=camera,slot=camSlot,head=head,left=eyeLeft,right=eyeRight,expressions=expressions
    }
    pending, dirty, saveAt = true, true, t + 350
end

local function eye_valid(value)
    return value >= 60 and value <= 250 and value % 5 == 0
end

local function motion_valid(h,l,r)
    return h >= 0 and h <= 160 and h % 5 == 0 and eye_valid(l) and eye_valid(r)
end

local function select_camera(name,slot,on)
    if camera then camRevision = camRevision + 1 end
    camera, camSlot, video, face, center = name, slot, on, nil, 0
    local p = cameras[identity(camera,camSlot)]
    head, eyeLeft, eyeRight = p and p.head or 100, p and p.left or 100, p and p.right or 100
    expressions = p and p.expressions or {}
    state.video = on and capture and "starting" or "idle"
end

local function select_mic(name,slot,on)
    if mic then revision = revision + 1 end
    mic, micSlot, audio, meter, undo = name, slot, on, nil, nil
    local p = profile()
    level = p and p.level or defaultLevel
    state.audio = on and capture and "starting" or "idle"
end

local function adjust(value,automatic)
    local p = profile()
    -- Replace records instead of mutating them so Undo can restore both a
    -- previous manual override and the calibration under it.
    undo = automatic and {profile=p,level=level} or nil
    put(mic,micSlot,value,automatic and value or (p and p.calibrated))
    level = value
end

local function changed()
    pending, dirty = true, true
end

function M.load(s)
    local nextMic, nextCamera = obs.obs_data_get_string(s,"mic"), obs.obs_data_get_string(s,"cam")
    local slot = mic and mic ~= nextMic and 1 or math.max(1, tonumber(obs.obs_data_get_int(s,"mic_slot")))
    local enabled = obs.obs_data_get_bool(s,"audio")
    local value = math.max(0, math.min(100, tonumber(obs.obs_data_get_int(s,"level"))))
    if not mic then
        mic, micSlot, audio = nextMic, slot, enabled
        local stored = read_entries(s,"mic_profiles",function(name,n,row)
            put(name,n,tonumber(obs.obs_data_get_int(row,"level")),tonumber(obs.obs_data_get_int(row,"calibrated")))
        end)
        -- Migrate the original single sensitivity to its current input only.
        if not stored then put(mic,micSlot,value) end
        local p = profile()
        level = p and p.level or defaultLevel
    elseif nextMic ~= mic or slot ~= micSlot or enabled ~= audio then
        select_mic(nextMic,slot,enabled)
    elseif value ~= level then
        adjust(value,false)
    end
    obs.obs_data_set_int(s,"level",level)
    obs.obs_data_set_int(s,"mic_slot",micSlot)
    local nextSlot = camera and camera ~= nextCamera and 1 or math.max(1, tonumber(obs.obs_data_get_int(s,"cam_slot")))
    local on = obs.obs_data_get_bool(s,"video")
    if not camera then
        read_entries(s,"camera_profiles",function(name,n,row)
            local h = tonumber(obs.obs_data_get_int(row,"head"))
            local l = tonumber(obs.obs_data_get_int(row,"eye_left"))
            local r = tonumber(obs.obs_data_get_int(row,"eye_right"))
            -- Earlier collections stored a single sensitivity for both lids.
            if l == 0 and r == 0 then
                local e = tonumber(obs.obs_data_get_int(row,"eyes"))
                if e <= 150 then l, r = e, e end
            end
            if motion_valid(h,l,r) and n >= 1 and n <= 4096 and #name <= 960 and name:find("%S") and not name:find("%c") then
                cameras[identity(name,n)] = {name=name,slot=n,head=h,left=l,right=r,expressions=load_expressions(row)}
            end
        end)
    end
    if camera ~= nextCamera or camSlot ~= nextSlot or video ~= on then select_camera(nextCamera,nextSlot,on) end
    obs.obs_data_set_int(s,"cam_slot",camSlot)
    hands = obs.obs_data_get_bool(s,"hands")
    changed()
end

function M.save(s)
    if not mic then return end
    obs.obs_data_set_bool(s,"audio",audio)
    obs.obs_data_set_bool(s,"video",video)
    obs.obs_data_set_string(s,"mic",mic)
    obs.obs_data_set_string(s,"cam",camera)
    obs.obs_data_set_int(s,"mic_slot",micSlot)
    obs.obs_data_set_int(s,"cam_slot",camSlot)
    obs.obs_data_set_int(s,"level",level)
    write_entries(s,"mic_profiles",profiles,function(row,p)
        obs.obs_data_set_int(row,"level",p.level)
        obs.obs_data_set_int(row,"calibrated",p.calibrated or -1)
    end)
    -- No landmarks, images or per-session neutral pose in the collection.
    write_entries(s,"camera_profiles",cameras,function(row,p)
        obs.obs_data_set_int(row,"head",p.head)
        obs.obs_data_set_int(row,"eye_left",p.left)
        obs.obs_data_set_int(row,"eye_right",p.right)
        write_expressions(row,p.expressions)
    end)
    saveAt = nil
end

local function preferences(panel)
    local obj = obs.obs_data_create()
    obs.obs_data_set_bool(obj,"audio",audio)
    obs.obs_data_set_bool(obj,"video",video)
    obs.obs_data_set_bool(obj,"hands",hands)
    obs.obs_data_set_bool(obj,"monitor",M.monitor)
    obs.obs_data_set_bool(obj,"capture",capture)
    obs.obs_data_set_string(obj,"mic",mic)
    obs.obs_data_set_string(obj,"camera",camera)
    obs.obs_data_set_int(obj,"sensitivity",level)
    obs.obs_data_set_int(obj,"micSlot",micSlot)
    obs.obs_data_set_int(obj,"micRevision",revision)
    obs.obs_data_set_int(obj,"camSlot",camSlot)
    obs.obs_data_set_int(obj,"camRevision",camRevision)
    obs.obs_data_set_int(obj,"head",head)
    obs.obs_data_set_int(obj,"eyeLeft",eyeLeft)
    obs.obs_data_set_int(obj,"eyeRight",eyeRight)
    write_expressions(obj,expressions)
    if not panel then obs.obs_data_set_int(obj,"center",center) end
    obs.obs_data_set_int(obj,"scan",scan)
    if panel then
        local p = profile()
        obs.obs_data_set_bool(obj,"hasProfile",p ~= nil)
        obs.obs_data_set_int(obj,"calibrated",p and p.calibrated or -1)
        obs.obs_data_set_string(obj,"audioState",state.audio)
        obs.obs_data_set_string(obj,"videoState",state.video)
    end
    local json = obs.obs_data_get_json(obj):gsub("[\r\n]","")
    obs.obs_data_release(obj)
    return json
end

function M.enabled() return audio or video end

function M.status(kind, value)
    if state[kind] ~= value then state[kind], dirty = value, true end
    if kind == "video" and value ~= "ready" and value ~= "nohands" then face, center = nil, 0 end
end

function M.reset()
    capture, meter = false, nil
    face, center = nil, 0
    state.audio, state.video = "idle", "idle"
    changed()
end

function M.sync(child, live)
    if live ~= capture then
        capture = live
        face, center = nil, 0
        state.audio = live and audio and "starting" or "idle"
        state.video = live and video and "starting" or "idle"
        changed()
    end
    if pending and child.send(preferences(false)) then pending = false end
end

function M.telemetry(line)
    if line:sub(1,9) == "!devices " and #line < 23000 then
        devices, listPending = line, true
    elseif M.monitor and line:match("^!level %-?%d+$") then
        meter = line
    elseif M.monitor and line:sub(1,6) == "!face " and #line < 650 then
        face = line
    end
end

function M.resetPanel()
    M.monitor, meter, listPending = false, nil, devices ~= nil
    face, center = nil, 0
    changed()
end

function M.publish(worker,t)
    if saveAt and t >= saveAt then
        saveAt = nil
        obs.obs_frontend_save()
    end
    if dirty then
        if worker.send("!settings " .. preferences(true)) then dirty = false end
    elseif listPending then
        if worker.send(devices) then listPending = false end
    elseif face and (preferFace or not meter) then
        if worker.send(face) then face, preferFace = nil, false end
    elseif meter and worker.send(meter) then meter, preferFace = nil, true end
end

function M.command(line,t)
    if line == "WATCH 1" or line == "WATCH 0" then
        M.monitor, meter = line == "WATCH 1", nil
        if not M.monitor then face, center = nil, 0 end
        changed()
        return
    elseif line == "SCAN" then
        scan, pending = scan + 1, true
        return
    end
    local key,gain,rest,peak,assist,rev = line:match("^SET expression (%l+) (%d+) (%d+) (%d+) (%d+) (%d+)$")
    if key then
        gain,rest,peak,assist = tonumber(gain),tonumber(rest),tonumber(peak),tonumber(assist)
        if not video or tonumber(rev) ~= camRevision or not expression_valid(key,gain,rest,peak,assist) then return end
        expressions[key]={name=key,gain=gain,rest=rest,peak=peak,assist=assist}
        remember_camera(t)
        return
    end
    local h,l,r,cam = line:match("^SET motion (%d+) (%d+) (%d+) (%d+)$")
    if not h then
        h,l,cam = line:match("^SET motion (%d+) (%d+) (%d+)$")
        if h and tonumber(l) > 150 then return end
        r = l
    end
    if h then
        h, l, r = tonumber(h), tonumber(l), tonumber(r)
        if not video or tonumber(cam) ~= camRevision or not motion_valid(h,l,r) then return end
        head, eyeLeft, eyeRight = h, l, r
        remember_camera(t)
        return
    end
    local action, value, target = line:match("^SET (%a+) (%d+) (%d+)$")
    if action == "center" then
        value = tonumber(value)
        if tonumber(target) ~= camRevision or value > 4294967295 then return end
        if value > 0 and (not video or not capture or not M.monitor or (state.video ~= "ready" and state.video ~= "nohands")) then return end
        center, pending = value, true
        return
    end
    if action == "level" or action == "calibrated" or action == "undo" then
        value = tonumber(value)
        if not audio or value > 100 or tonumber(target) ~= revision then return end
        if action == "undo" then
            if not undo or value ~= undo.level then return end
            profiles[identity(mic,micSlot)] = undo.profile
            level, undo = undo.level, nil
        else
            adjust(value,action == "calibrated")
        end
        changed()
        if action == "level" then saveAt = t + 350 else obs.obs_frontend_save() end
        return
    end
    local kind, arg = line:match("^SET (%a+) (.*)$")
    if kind ~= "audio" and kind ~= "video" then return end
    local slot, label = arg:match("^(%d+) (.+)$")
    slot = tonumber(slot)
    if arg ~= "off" and (not slot or slot < 1 or slot > 4096 or #label > 960 or label:find("%c")) then return end
    local on = arg ~= "off"
    if kind == "audio" then
        if not on then label, slot = mic, micSlot end
        if audio == on and mic == label and micSlot == slot then dirty = true; return end
        select_mic(label,slot,on)
    else
        if not on then label, slot = camera, camSlot end
        if video == on and camera == label and camSlot == slot then dirty = true; return end
        select_camera(label,slot,on)
    end
    changed()
    obs.obs_frontend_save()
end

return M
