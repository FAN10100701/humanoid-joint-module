@echo off
rem ============================================================
rem Humanoid Robot Learning Site - One-Click Self Check
rem Checks: JS syntax / links / search index / sitemap / version chain
rem
rem Encoding note (repo hard rule #3): cmd.exe reads a no-BOM UTF-8 .bat
rem using the OEM code page (936/GBK on zh-CN Windows), so the Chinese path
rem literal below gets mangled and the .ps1 is NOT found. Switching to 65001
rem first makes cmd parse the rest of this file as UTF-8.
rem Verified 2026-12-09: without chcp -> "MISSING"; with chcp -> "FOUND".
rem ============================================================
chcp 65001 >nul
title 学习站一键自检
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0一键自检.ps1"
echo.
pause
