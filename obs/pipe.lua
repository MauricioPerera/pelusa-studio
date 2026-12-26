-- Windows x64. Only the worker's own pipes and NUL are inherited.
-- PeekNamedPipe prevents OBS's main thread from waiting for a video frame.
local ffi = require("ffi")
local win = ffi.load("kernel32")
if not pcall(ffi.typeof, "PelusaStartup") then
    ffi.cdef[[
    typedef struct { uint32_t size; void *security; int inherit; } PelusaSecurity;
    typedef struct {
        uint32_t size;
        void *reserved, *desktop, *title;
        uint32_t x,y,w,h,xChars,yChars,fill,flags;
        uint16_t show, reservedSize;
        void *reservedData, *input, *output, *err;
    } PelusaStartup;
    typedef struct { PelusaStartup base; void *attributes; } PelusaExtended;
    typedef struct { void *process, *thread; uint32_t pid, tid; } PelusaProcess;
    int __stdcall MultiByteToWideChar(unsigned int, unsigned long, const char *, int, uint16_t *, int);
    int __stdcall CreatePipe(void **, void **, PelusaSecurity *, uint32_t);
    void *__stdcall CreateFileW(const uint16_t *, uint32_t, uint32_t, PelusaSecurity *, uint32_t, uint32_t, void *);
    int __stdcall CloseHandle(void *);
    int __stdcall SetHandleInformation(void *, uint32_t, uint32_t);
    int __stdcall InitializeProcThreadAttributeList(void *, uint32_t, uint32_t, size_t *);
    int __stdcall UpdateProcThreadAttribute(void *, uint32_t, uintptr_t, void *, size_t, void *, void *);
    void __stdcall DeleteProcThreadAttributeList(void *);
    int __stdcall CreateProcessW(const uint16_t *, uint16_t *, void *, void *, int, uint32_t, void *,
                                const uint16_t *, PelusaExtended *, PelusaProcess *);
    int __stdcall PeekNamedPipe(void *, void *, uint32_t, uint32_t *, uint32_t *, uint32_t *);
    int __stdcall ReadFile(void *, void *, uint32_t, uint32_t *, void *);
    ]]
end
pcall(ffi.cdef, [[int __stdcall WriteFile(void *, const void *, uint32_t, uint32_t *, void *);]])

local function wide(s)
    local out = ffi.new("uint16_t[?]", #s+1)
    if win.MultiByteToWideChar(65001, 8, s, -1, out, #s+1) == 0 then return nil end
    return out
end

local function quote(value)
    -- All arguments go straight to node.exe. A shell is never involved.
    if value:find('[%c"]') or value:sub(-1) == "\\" then return nil end
    return '"' .. value .. '"'
end

local workers = {controller="controller.cjs", library="library.cjs", panel="panel.cjs"}
local function start(dir, args, worker)
    -- The Windows archive shares its pinned runtime with the desktop studio.
    -- A separately staged controller still works with a system installation.
    local exe = dir .. "..\\runtime\\node.exe"
    if not obslua.os_file_exists(exe) then exe = "C:\\Program Files\\nodejs\\node.exe" end
    local command = {quote(exe), quote(dir..workers[worker or "controller"])}
    for _,arg in ipairs(args) do
        local part = quote(arg)
        if not part then return nil end
        command[#command+1] = part
    end
    local app, line, cwd = wide(exe), wide(table.concat(command, " ")), wide(dir)
    if not app or not line or not cwd then return nil end

    local sa = ffi.new("PelusaSecurity")
    sa.size, sa.inherit = ffi.sizeof(sa), 1
    local rd, wr = ffi.new("void *[1]"), ffi.new("void *[1]")
    if win.CreatePipe(rd,wr,sa,32768) == 0 then return nil end
    local reader, writer = ffi.new("void *[1]"), ffi.new("void *[1]")
    local duplex = worker ~= "library"
    if duplex and win.CreatePipe(reader,writer,sa,32768) == 0 then
        win.CloseHandle(rd[0]); win.CloseHandle(wr[0])
        return nil
    end
    local nul = win.CreateFileW(wide("NUL"),0xc0000000,3,sa,3,0,nil)
    local handles = ffi.new("void *[3]", {wr[0],nul,reader[0]})
    local size = ffi.new("size_t[1]")
    win.InitializeProcThreadAttributeList(nil,1,0,size)
    local attrs = ffi.new("uint8_t[?]",tonumber(size[0]))
    local ok = false
    if win.InitializeProcThreadAttributeList(attrs,1,0,size) ~= 0 then
        local startup = ffi.new("PelusaExtended")
        local proc = ffi.new("PelusaProcess")
        startup.base.size, startup.base.flags = ffi.sizeof(startup), 0x100
        startup.base.input, startup.base.output, startup.base.err = duplex and reader[0] or nul, wr[0], nul
        startup.attributes = attrs
        if win.SetHandleInformation(rd[0],1,0) ~= 0 and
           (not duplex or win.SetHandleInformation(writer[0],1,0) ~= 0) and
           win.UpdateProcThreadAttribute(attrs,0,0x20002,handles,ffi.sizeof("void *")*(duplex and 3 or 2),nil,nil) ~= 0 and
           win.CreateProcessW(app,line,nil,nil,1,0x08080000,nil,cwd,startup,proc) ~= 0 then
            win.CloseHandle(proc.thread)
            win.CloseHandle(proc.process)
            ok = true
        end
        win.DeleteProcThreadAttributeList(attrs)
    end
    win.CloseHandle(nul)
    win.CloseHandle(wr[0])
    if duplex then win.CloseHandle(reader[0]) end
    if not ok then
        if duplex then win.CloseHandle(writer[0]) end
        win.CloseHandle(rd[0])
        return nil
    end

    local bytes = ffi.new("uint32_t[1]")
    local buffer = ffi.new("char[32768]")
    -- At most one short message fits in the empty pipe before we wait for
    -- its acknowledgement. Coalesce changes instead of queuing UI events.
    local ready = duplex
    return {
        ack = function() ready = true end,
        send = function(message)
            if not ready or writer[0] == nil or #message > 24000 or message:find("[\r\n]") then return false end
            local line = message .. "\n"
            if win.WriteFile(writer[0],line,#line,bytes,nil) == 0 or bytes[0] ~= #line then return false end
            ready = false
            return true
        end,
        read = function()
            if rd[0] == nil or win.PeekNamedPipe(rd[0],nil,0,nil,bytes,nil) == 0 then return nil end
            if bytes[0] == 0 then return "" end
            local count = math.min(tonumber(bytes[0]),ffi.sizeof(buffer))
            if win.ReadFile(rd[0],buffer,count,bytes,nil) == 0 then return nil end
            return ffi.string(buffer,tonumber(bytes[0]))
        end,
        close = function()
            if writer[0] ~= nil then win.CloseHandle(writer[0]); writer[0] = nil end
            if rd[0] ~= nil then win.CloseHandle(rd[0]); rd[0] = nil end
        end
    }
end
return start
