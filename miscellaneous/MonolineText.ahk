; ==============================================================
;  Illustrator hotkey - Monoline Text (MonolineText.jsx)
; --------------------------------------------------------------
;  F5    Open the Monoline Text window.
;        Nothing selected      -> write new text
;        A Monoline Text selected -> edit it
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as MonolineText.jsx.
;  The hotkey only exists while Illustrator is the active window;
;  everywhere else F5 behaves as normal.
;
;  Heads-up: inside Illustrator, F5 normally opens the Brushes
;  panel. While this file is running it does this instead.
;  If you had MonolineText on an Illustrator Action with a hotkey,
;  you can delete that Action now.
;
;  Want a different key? Edit the line under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win      e.g.  ^+m  =  Ctrl+Shift+M
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

#HotIf WinActive("ahk_exe Illustrator.exe")
F5::RunJsx("MonolineText.jsx")
#HotIf

; Runs a script that sits next to this file inside Illustrator.
RunJsx(fileName) {
    static busy := false
    if busy                      ; ignore a second press while the window is still open
        return
    busy := true
    try {
        jsx := A_ScriptDir "\" fileName
        if !FileExist(jsx) {
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Monoline Text", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Monoline Text", "Icon!")
                return
            }
        }

        ; Run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        try ai.DoJavaScript("$.evalFile(new File('" scriptPath "'));")
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Monoline Text", "Icon!")
    } finally {
        busy := false
    }
}
