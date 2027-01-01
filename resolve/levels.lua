-- Writes what lies on the open timeline into a file (OTIO), with the volume and the fades of every clip: Resolve has no
-- other way to tell them. Changes nothing in the project. Where to: the environment variable BGM_OUT.
-- With BGM_CLIPS set, it also prints everything else the Levels page wants to know about each clip. Asked one by one over the
-- plugin connection, the same questions take many times longer.
local resolve = (Resolve and Resolve()) or (bmd and bmd.scriptapp and bmd.scriptapp("Resolve"))
local project = resolve and resolve:GetProjectManager():GetCurrentProject()
local timeline = project and project:GetCurrentTimeline()
if not (timeline and timeline:Export(os.getenv("BGM_OUT"), resolve.EXPORT_OTIO, resolve.EXPORT_NONE)) then return end
print("WRITTEN\t" .. timeline:GetUniqueId())
if not os.getenv("BGM_CLIPS") then return end

local out, files, count = {}, {}, 0
local function line(...) -- words with a tab in between; what isn't a plain letter is written as %XX
  local l = {...}
  for i = 1, select("#", ...) do l[i] = tostring(l[i] == nil and "" or l[i]):gsub("[^%w%-_%.]", function(c) return string.format("%%%02X", c:byte()) end) end
  out[#out + 1] = table.concat(l, "\t")
end
local ok = pcall(function() -- an older Resolve may not know one of these: then the page asks one by one
  for i = 1, timeline:GetTrackCount("audio") do
    line("TRACK", i, timeline:GetTrackName("audio", i), timeline:GetIsTrackEnabled("audio", i), timeline:GetIsTrackLocked("audio", i))
    for _, x in ipairs(timeline:GetItemListInTrack("audio", i) or {}) do
      local m, k = x:GetMediaPoolItem(), ""
      if m then k = m:GetUniqueId(); if not files[k] then files[k] = true; line("FILE", k, m:GetClipProperty("FPS"), m:GetClipProperty("File Path")) end end
      line("CLIP", x:GetUniqueId(), x:GetStart(), x:GetEnd(), x:GetClipEnabled(), k, x:GetSourceStartFrame(), x:GetSourceEndFrame(), x:GetLeftOffset(), #(x:GetLinkedItems() or {}), x:GetName()); count = count + 1
    end
  end
end)
if ok then line("ALL", count); print(table.concat(out, "\n")) end
