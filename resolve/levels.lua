-- Writes what lies on the open timeline into a file (OTIO), with the volume and the fades of every clip: Resolve has no
-- other way to tell them. Changes nothing in the project. Where to: the environment variable BGM_OUT.
local resolve = (Resolve and Resolve()) or (bmd and bmd.scriptapp and bmd.scriptapp("Resolve"))
local project = resolve and resolve:GetProjectManager():GetCurrentProject()
local timeline = project and project:GetCurrentTimeline()
if timeline and timeline:Export(os.getenv("BGM_OUT"), resolve.EXPORT_OTIO, resolve.EXPORT_NONE) then print("WRITTEN\t" .. timeline:GetUniqueId()) end
