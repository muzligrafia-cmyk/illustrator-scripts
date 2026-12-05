; ==============================================================
;  Illustrator hotkeys - Cleanup (Cleanup.js, "Refined Laser Janitor")
; --------------------------------------------------------------
;  Ctrl+F5       Run the cleanup with the saved options
;  Ctrl+Alt+F5   Open the options window (Save, or Save and run)
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as Cleanup.js.
;  The hotkeys only exist while Illustrator is the active window.
;
;  If Ctrl+F5 is still tied to an Illustrator Action that runs
;  Cleanup, remove that Action's shortcut (or the Action itself),
;  otherwise both could fire.
;
;  Want different keys? Edit the lines under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

#HotIf WinActive("ahk_exe Illustrator.exe")
^F5::RunJsx("Cleanup.js", "CLEANUP_MODE", "run")
^!F5::RunJsx("Cleanup.js", "CLEANUP_MODE", "options")
#HotIf

; Sets a variable, then runs a script that sits next to this file inside Illustrator.
RunJsx(fileName, varName, value) {
    static busy := false
    if busy                      ; ignore a second press while the first is still running
        return
    busy := true
    try {
        jsx := A_ScriptDir "\" fileName
        if !FileExist(jsx) {
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Cleanup", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Cleanup", "Icon!")
                return
            }
        }

        ; Set the variable, then run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        code := varName " = '" value "'; $.evalFile(new File('" scriptPath "'));"
        try ai.DoJavaScript(code)
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Cleanup", "Icon!")
    } finally {
        busy := false
    }
}
