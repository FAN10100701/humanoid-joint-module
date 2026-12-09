@echo off
rem ============================================================
rem Humanoid Robot Learning Site - One Click Launcher
rem Double-click: start the local http server and open the browser.
rem The 3D pages must be served over http (URDF/STL/Three.js cannot load
rem under file://, opening the html directly gives a blank page).
rem
rem Encoding note (repo hard rule #3): cmd.exe reads a no-BOM UTF-8 .bat
rem using the OEM code page (936/GBK on zh-CN Windows), so the Chinese path
rem literal below gets mangled and the .ps1 is NOT found. Switching to 65001
rem first makes cmd parse the rest of this file as UTF-8.
rem Verified 2026-12-09: without chcp -> "MISSING"; with chcp -> "FOUND".
rem ============================================================
chcp 65001 >nul
title 人形机器人学习站 - Local Server
start "学习站本地服务器" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0启动服务器.ps1"
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:8123/
