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
    const videos = request.videos || [];

    if (videos.length === 0) {
      sendResponse({ success: true });
      return true;
    }

    sendResponse({ success: true });

    (async () => {
      for (let i = 0; i < videos.length; i++) {
        const video = videos[i];
        const promptUrl = 'https://gemini.google.com/u/0/gem/df372934aec1?auto_prompt=' + encodeURIComponent(video.url);

        // Open the tab
        await new Promise(resolve => chrome.tabs.create({ url: promptUrl }, resolve));

        // Remove this video from the queue
        await new Promise(resolve => {
          chrome.storage.local.get(['videoQueue'], (result) => {
            const queue = (result.videoQueue || []).filter(v => v.url !== video.url);
            chrome.storage.local.set({ videoQueue: queue }, resolve);
          });
        });

        // If not the last item, wait for interval
        if (i < videos.length - 1) {
          await new Promise(resolve => setTimeout(resolve, interval * 1000));
        }
      }

      // Done
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        title: '批量总结完成',
        message: `已将 ${videos.length} 个视频发送到 Gemini。`
      });
    })();

    return true;
  }
});
