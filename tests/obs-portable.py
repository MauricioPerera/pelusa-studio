"""Smoke-test a freshly extracted OBS controller with OBS's own LuaJIT DLL.
The test never starts OBS, activates devices or opens a user's scene collection.
"""
import ctypes as c
import os
from pathlib import Path
import sys
import time

obs = Path(sys.argv[1]).resolve()
assert obs.is_relative_to(Path("build").resolve())
assert (obs.parent / "runtime/node.exe").is_file()
assert (obs / "pelusa.lua").is_file()
assert not (obs / "panel-session.js").exists()
lib = c.CDLL(os.environ["PELUSA_OBS_LUA"])
os.chdir(obs)
os.environ.pop("NODE_PATH", None)
os.environ.pop("NODE_OPTIONS", None)
os.environ["PATH"] = str(Path(os.environ["SystemRoot"]) / "System32")
lib.luaL_newstate.restype = c.c_void_p
lib.luaL_openlibs.argtypes = [c.c_void_p]
lib.lua_close.argtypes = [c.c_void_p]
lib.luaL_loadstring.argtypes = [c.c_void_p, c.c_char_p]
lib.lua_pcall.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_int]
lib.lua_tolstring.argtypes = [c.c_void_p, c.c_int, c.c_void_p]
lib.lua_tolstring.restype = c.c_char_p
vm = lib.luaL_newstate()
lib.luaL_openlibs(vm)


def execute(src):
    if lib.luaL_loadstring(vm, src.encode("utf8")) or lib.lua_pcall(vm, 0, 0, 0):
        raise RuntimeError(lib.lua_tolstring(vm, -1, None).decode("utf8", "replace"))


try:
    script_path = "".join("\\%03d" % b for b in (obs.as_posix() + "/").encode("utf8"))
    execute('function script_path() return "' + script_path + '" end')
    execute(r"""
    local ffi = require('ffi')
    ffi.cdef[[void __stdcall Sleep(unsigned long ms);]]
    local win = ffi.load("kernel32")
    local dir = script_path():gsub("/", "\\")
    obslua = {os_file_exists=function(file)
        assert(file == dir .. [[..\runtime\node.exe]])
        return true
    end}
    dofile('pelusa.lua')
    assert(type(script_load) == "function" and type(script_update) == "function")
    -- Find the actual process starter captured by the exported Lua callbacks.
    local seen = {}
    local function find(fn)
        if seen[fn] then return end
        seen[fn] = true
        for i=1,200 do
            local name, value = debug.getupvalue(fn, i)
            if not name then break end
            if name == "start" and type(value) == "function" then return value end
            if type(value) == "function" then
                local found = find(value)
                if found then return found end
            end
        end
    end
    local start = assert(find(script_load), "Falta el arranque del controlador")
    local function expect(worker, message)
        local proc = assert(start(dir, {}, worker))
        local data = ""
        for i=1,220 do
            local line = proc.read()
            if not line then break end
            data = data .. line
            if data:find(message, 1, true) then break end
            win.Sleep(50)
        end
        proc.close()
        assert(data:find(message,1,true), "Sin respuesta de " .. worker)
    end
    expect("panel", "READY")
    expect("controller", "!controller start")
    """)
finally:
    lib.lua_close(vm)
for _ in range(100):
    if not (obs / "panel-session.js").exists():
        break
    time.sleep(.05)
assert not (obs / "panel-session.js").exists()
print("OK - LuaJIT de OBS, rutas Unicode, procesos locales y cierre de sesión")
