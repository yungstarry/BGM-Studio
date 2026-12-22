-- Which timeline is open in Resolve right now. Reads only.
-- (The plugin connection can go on reporting the timeline that was open before; the script connection doesn't.)
local resolve = (Resolve and Resolve()) or (bmd and bmd.scriptapp and bmd.scriptapp("Resolve"))
local project = resolve and resolve:GetProjectManager():GetCurrentProject()
local timeline = project and project:GetCurrentTimeline()
if timeline then print("CURRENT\t" .. timeline:GetUniqueId()) end
