if(location.origin==='http://127.0.0.1:4182')chrome.runtime.onMessage.addListener((data,sender,reply)=>{
 if(sender.id!==chrome.runtime.id||data.type!=='brain-v4-capture')return
 if(document.body.dataset.receive!=='yes'){reply(false);return}
 window.postMessage(data,location.origin);reply(true)
})
