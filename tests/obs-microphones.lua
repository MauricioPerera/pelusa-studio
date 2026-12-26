-- Run from the repository root using Lua 5.1 or LuaJIT. Simulate only
-- OBS's data containers. The production preferences and commands run as is.
local saves, published = 0, {}
local function assign(obj,key,value) obj[key] = value end
local function noop() end
obslua = {
    obs_data_create = function() return {} end,
    obs_data_release = noop,
    obs_data_get_int = function(o,k) return o[k] or 0 end,
    obs_data_get_string = function(o,k) return o[k] or "" end,
    obs_data_get_bool = function(o,k) return o[k] or false end,
    obs_data_get_array = function(o,k) return o[k] end,
    obs_data_set_bool = assign, obs_data_set_string = assign,
    obs_data_set_int = assign, obs_data_set_array = assign,
    obs_data_array_create = function() return {} end,
    obs_data_array_item = function(t,i) return t[i+1] end,
    obs_data_array_count = function(t) return #t end,
    obs_data_array_push_back = table.insert, obs_data_array_release = noop,
    obs_data_get_json = function(o) published=o; return "{}" end,
    obs_frontend_save = function() saves=saves+1 end
}

local scene = {mic="Micrófono de prueba",cam="Cámara de prueba",level=61,audio=true,video=true,hands=true}
local settings
local function open(data)
    settings=dofile("obs/settings.lua")
    settings.load(data)
    settings.load(data) -- OBS may call script_update again at startup
end
local pipe = {send=function() return true end}
local function read()
    settings.publish(pipe,0)
    return published
end
local function expect(level,calibrated,hasProfile)
    local p=read()
    assert(p.sensitivity==level,"Expected "..level.." but got "..tostring(p.sensitivity))
    assert(p.calibrated==(calibrated or -1),"Unexpected calibration "..tostring(p.calibrated))
    assert(p.hasProfile==(hasProfile~=false))
    assert(p.camera=="Cámara de prueba" and p.video and p.hands)
    return p
end
local function send(cmd) settings.command(cmd,1) end
local function level(kind,value) send("SET "..kind.." "..value.." "..read().micRevision) end
local function pick(name,n) send("SET audio "..(n or 1).." "..name) end
local a,b=scene.mic,"USB"
open(scene)
expect(61)
pick(b)
expect(50,nil,false)
level("calibrated",82)
local old=expect(82,82).micRevision
pick(a)
expect(61)
send("SET level 97 "..old)
expect(61)
level("calibrated",43)
expect(43,43)
level("level",38)
expect(38,43)
pick(b) -- Before the 350 ms save delay
expect(82,82)
pick(a)
expect(38,43)
settings.save(scene)
assert(#scene.mic_profiles==2)
assert(scene.level==38 and scene.mic==a)
open(scene)
expect(38,43)
level("level",43)
expect(43,43)
pick(b)
expect(82,82)
print("OK - migration, per-input levels, rapid changes, restart and manual override")

level("level",55)
level("calibrated",76)
expect(76,76)
level("undo",55)
expect(55,82)
level("undo",76)
expect(55,82)
send("SET audio off")
assert(not expect(55,82).audio)
level("level",12)
pick(b)
assert(expect(55,82).audio)
pick(b,2)
expect(50,nil,false)
level("calibrated",100)
expect(100,100)
level("undo",50)
expect(50,nil,false)
level("calibrated",0)
expect(0,0)
pick(b,1)
expect(55,82)
pick(" USB ",2)
expect(0,0)
settings.save(scene)
assert(#scene.mic_profiles==3)
open(scene)
expect(0,0)
pick(b,1)
expect(55,82)
print("OK - Undo, disable, re-enable, duplicate names and 0/100 percent")

pick("Nuevo")
settings.save(scene)
open(scene)
expect(50,nil,false)
level("calibrated",50)
expect(50,50)
settings.sync(pipe,true)
assert(published.mic=="Nuevo" and published.sensitivity==50 and published.mic_profiles==nil)
assert(published.calibrated==nil and type(published.micRevision)=="number")
pick(a)
settings.sync(pipe,true)
assert(published.mic==a and published.sensitivity==43)
settings.save(scene)
scene.level=32
settings.load(scene)
expect(32,43)
scene.mic=b
settings.load(scene)
expect(55,82)
assert(scene.level==55)
local other={mic=b,cam="Cámara de prueba",level=45,audio=true,video=true,hands=true}
open(other)
expect(45)
pick(a)
expect(50,nil,false)
assert(saves>0)
print("OK - equal calibration, capture settings, script controls and independent collections")

-- Camera profile keys are independent of the mic, even for identical labels.
local function camera(h,l,r)
    local p=read()
    assert(p.head==h and p.eyeLeft==l and p.eyeRight==(r or l),"Unexpected camera gains")
    assert(p.mic==a and p.sensitivity==50 and p.calibrated==-1)
    assert(p.center==nil and p.camera_profiles==nil)
    return p.camRevision
end
local first=camera(100,100)
send("SET motion 0 150 "..first)
camera(0,150)
send("SET video 2 Cámara de prueba")
local second=camera(100,100)
assert(first~=second)
send("SET motion 160 60 "..first)
send("SET motion 165 95 "..second)
send("SET motion 55 69 "..second)
send("SET motion 70 55 "..second)
camera(100,100)
send("SET motion 135 80 "..second)
camera(135,80)
send("SET video off")
local disabled=camera(135,80)
send("SET motion 15 95 "..disabled)
camera(135,80)
send("SET video 1 Cámara de prueba")
camera(0,150)
settings.save(other)
assert(#other.camera_profiles==2)
open(other)
camera(0,150)
send("SET video 2 Cámara de prueba")
second=camera(135,80)
settings.sync(pipe,true)
assert(published.center==0 and published.camRevision==second)
settings.status("video","ready")
send("SET center 12 "..second)
settings.sync(pipe,true)
assert(published.center==0)
send("WATCH 1")
send("SET center 4294967295 "..second)
settings.sync(pipe,true)
assert(published.center==4294967295)
send("SET motion 85 95 "..second)
settings.sync(pipe,true)
assert(published.center==4294967295 and published.head==85 and published.eyeLeft==95 and published.eyeRight==95)
settings.save(other)
assert(other.center==nil and other.camera_profiles[2].center==nil)
send("WATCH 0")
settings.sync(pipe,true)
assert(published.center==0)
send("WATCH 1")
send("SET center 91 "..second)
send("SET video 1 Cámara de prueba")
send("SET center 92 "..second)
settings.sync(pipe,true)
assert(published.center==0 and published.head==0 and published.eyeLeft==150 and published.eyeRight==150)
open(other)
camera(85,95)
settings.sync(pipe,true)
assert(published.center==0)
print("OK - camera sensitivities, independent slots, stale commands and temporary centering")

other.camera_profiles={{name="Cámara de prueba",slot=1,head=115,eyes=85},{name="Cámara de prueba",slot=2,head=0,eyes=135}}
open(other)
local rev=camera(0,135)
send("SET motion 0 210 70 "..rev)
camera(0,210,70)
send("SET motion 0 255 80 "..rev)
send("SET motion 0 110 63 "..rev)
camera(0,210,70)
send("SET video 1 Cámara de prueba")
local nextRev=camera(115,85)
send("SET motion 90 60 250 "..rev)
camera(115,85)
send("SET motion 115 60 250 "..nextRev)
camera(115,60,250)
settings.save(other)
assert(other.camera_profiles[1].eye_left==60 and other.camera_profiles[1].eye_right==250)
assert(other.camera_profiles[2].eye_left==210 and other.camera_profiles[2].eye_right==70)
open(other)
camera(115,60,250)
send("SET video 2 Cámara de prueba")
camera(0,210,70)
print("OK - migration from shared sensitivity and per-eye persistence across camera changes and restart")

local function gesture(name,gain,rest,peak,assist)
    local p=read()
    for _,e in ipairs(p.expressions or {}) do
        if e.name==name then
            assert(e.gain==gain and e.rest==rest and e.peak==peak and e.assist==assist)
            return
        end
    end
    assert(gain==nil,"Missing expression "..name)
end
rev=camera(0,210,70)
gesture("smile")
send("SET expression smile 145 4 66 0 "..rev)
send("SET expression browleft 100 2 53 1 "..rev)
send("SET expression smile 155 5 33 1 "..rev)
send("SET expression smile 245 5 33 0 "..rev)
send("SET expression tongue 100 30 38 0 "..rev)
send("SET expression test 100 0 0 0 "..rev)
send("SET motion 120 250 245 "..rev)
camera(120,250,245)
gesture("smile",145,4,66,0)
gesture("browleft",100,2,53,1)
assert(#read().expressions==2)
send("SET video 1 Cámara de prueba")
nextRev=camera(115,60,250)
send("SET expression smile 0 0 0 0 "..rev)
gesture("smile")
send("SET expression smile 85 8 38 0 "..nextRev)
gesture("smile",85,8,38,0)
gesture("browleft")
settings.save(other)
open(other)
camera(115,60,250)
gesture("smile",85,8,38,0)
send("SET video 2 Cámara de prueba")
rev=camera(120,250,245)
gesture("smile",145,4,66,0)
gesture("browleft",100,2,53,1)
send("SET expression smile 100 0 0 0 "..rev)
gesture("smile",100,0,0,0)
gesture("browleft",100,2,53,1)
print("OK - per-gesture profiles, camera slots, restart, wrong revision and individual reset")
