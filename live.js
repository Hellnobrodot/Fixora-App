"use strict";
const $=s=>document.querySelector(s)
const params=new URLSearchParams(location.hash.slice(1))
history.replaceState(null,"",location.pathname)
const video=$("#screen"), note=$("#note"), launch=$("#launch")
$("#exit").onclick=()=>history.back()
