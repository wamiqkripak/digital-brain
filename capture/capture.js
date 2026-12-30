const button=document.querySelector('button')
const allowed=new Map([['chatgpt.com','ChatGPT'],['claude.ai','Claude'],['gemini.google.com','Gemini'],['grok.com','Grok'],['www.perplexity.ai','Perplexity'],['chat.deepseek.com','DeepSeek'],['copilot.microsoft.com','Copilot']])
button.onclick=async()=>{
 button.disabled=true
 try{
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 const site=tab.url&&allowed.get(new URL(tab.url).hostname)
 if(!site||!tab.url.startsWith('https:'))throw Error('Open a supported personal AI chat. Business and financial sites are excluded.')
 const [target]=await chrome.tabs.query({url:'http://127.0.0.1/*'}).then(tabs=>tabs.filter(t=>new URL(t.url).origin==='http://127.0.0.1:4182'))
 if(!target)throw Error('Open and unlock Digital Brain in this Brave profile first.')
 const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
 const chosen=window.getSelection()?.toString().trim()
 const main=document.querySelector('main,[role=main]')
 return {text:(chosen||main?.innerText||'').slice(0,200000),href:location.href}
 }})
 if(result.result.href!==tab.url)throw Error('The tab changed. Try again.')
 const image=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:92})
 const [check]=await chrome.tabs.query({active:true,currentWindow:true})
 if(check.id!==tab.id||check.url!==tab.url)throw Error('Tab changed. Nothing sent.')
 const accepted=await chrome.tabs.sendMessage(target.id,{type:'brain-v4-capture',text:result.result.text,image,site})
 if(!accepted)throw Error('Unlock Digital Brain, close its open panels and try again.')
 await chrome.tabs.update(target.id,{active:true})
 await chrome.windows.update(target.windowId,{focused:true})
 window.close()
 }catch(e){document.querySelector('#status').textContent=e.message.includes('Receiving end')?'Refresh the Digital Brain tab and try again.':e.message}
 finally{button.disabled=false}
}
