@echo off
title 肉身证券
cd /d "%~dp0"
where node >nul 2>nul || (echo 这台电脑没有装 Node.js，先去 nodejs.org 装一个。& pause & exit /b)
node serve.mjs --open --lan %*
pause
