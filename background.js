// Listen for messages from content scripts or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'addVideo') {
    chrome.storage.local.get(['videoQueue'], (result) => {
      let queue = result.videoQueue || [];
      // Avoid exact duplicates
      if (!queue.find(v => v.url === request.video.url)) {
        queue.push(request.video);
        chrome.storage.local.set({ videoQueue: queue }, () => {
          sendResponse({ success: true, count: queue.length });
        });
      } else {
        sendResponse({ success: false, reason: 'duplicate', count: queue.length });
      }
    });
    return true; // Keep the message channel open for async response
  } else if (request.action === 'startBatchProcess') {
    const interval = request.interval || 15;
    
    chrome.storage.local.get(['videoQueue'], async (result) => {
      let queue = result.videoQueue || [];
      if (queue.length === 0) {
        sendResponse({ success: true });
        return;
      }
      
      sendResponse({ success: true });
      
      for (let i = 0; i < queue.length; i++) {
        const video = queue[i];
        const promptUrl = 'https://gemini.google.com/u/0/gem/df372934aec1?auto_prompt=' + encodeURIComponent(video.url);
        
        // Open the tab
        await new Promise(resolve => chrome.tabs.create({ url: promptUrl }, resolve));
        
        // Remove from queue (so UI updates)
        const newQueue = queue.slice(i + 1);
        await new Promise(resolve => chrome.storage.local.set({ videoQueue: newQueue }, resolve));
        
        // If not the last item, wait for interval
        if (i < queue.length - 1) {
          await new Promise(resolve => setTimeout(resolve, interval * 1000));
        }
      }
      
      // Done
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', // Transparent 1x1 gif
        title: '批量总结完成',
        message: '所有的视频已经发送到 Gemini。'
      });
    });
    
    return true;
  }
});
