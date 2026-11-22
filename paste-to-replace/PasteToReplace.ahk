; ==============================================================
;  Illustrator hotkeys - Paste to Replace
; --------------------------------------------------------------
;  Ctrl+Shift+R       Paste to Replace, silently (last saved settings)
;  Ctrl+Alt+Shift+R   Paste to Replace options window
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as PasteToReplace.jsx.
;  The hotkeys only exist while Illustrator is the active window;
;  everywhere else the keys behave as normal.
;
;  Want different keys? Edit the lines under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win      e.g.  ^+r  =  Ctrl+Shift+R
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

#HotIf WinActive("ahk_exe Illustrator.exe")
^+r::RunJsx("PasteToReplace.jsx", "PTR_MODE", "silent")
^!+r::RunJsx("PasteToReplace.jsx", "PTR_MODE", "dialog")
#HotIf

; Runs a script that sits next to this file inside Illustrator,
; after setting one variable that tells the script what to do.
RunJsx(fileName, varName, value) {
    static busy := false
    if busy                      ; ignore a second press while the first is still running
        return
    busy := true
    try {
        jsx := A_ScriptDir "\" fileName
        if !FileExist(jsx) {
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Paste to Replace", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Paste to Replace", "Icon!")
                return
            }
        }

        ; Set the variable, then run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        code := varName " = '" value "'; $.evalFile(new File('" scriptPath "'));"
        try ai.DoJavaScript(code)
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Paste to Replace", "Icon!")
    } finally {
        busy := false
    }
}
