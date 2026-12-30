@echo off
setlocal
cd /d "%~dp0"
title Digital Brain - local preview
echo Keep this window open to use the local preview.
echo Close it when you finish. Your saved memories are in this browser profile.
node open.mjs
if errorlevel 1 pause

