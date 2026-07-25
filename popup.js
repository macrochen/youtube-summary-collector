document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('video-list');
  const countEl = document.getElementById('count-badge');
  const exportBtn = document.getElementById('export-btn');
  const summarizeCurrentBtn = document.getElementById('summarize-current-btn');
  const batchSummarizeBtn = document.getElementById('batch-summarize-btn');
  const intervalInput = document.getElementById('interval-input');

  intervalInput.addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    if (val && val >= 5) {
      chrome.storage.local.set({ batchInterval: val });
    }
  });

  function renderList(queue) {
    listEl.innerHTML = '';
    countEl.innerText = queue.length;
    
    if (queue.length === 0) {
      listEl.innerHTML = '<li style="justify-content:center;color:#999;font-size:12px;">队列为空</li>';
      exportBtn.disabled = true;
      exportBtn.style.backgroundColor = '#ccc';
      batchSummarizeBtn.disabled = true;
      return;
    }

    exportBtn.disabled = false;
    exportBtn.style.backgroundColor = '#065fd4';
    batchSummarizeBtn.disabled = false;

    queue.forEach((video, index) => {
      const li = document.createElement('li');
      
      const titleSpan = document.createElement('span');
      titleSpan.className = 'video-title';
      titleSpan.innerText = video.title;
      titleSpan.title = video.title; // hover to see full
      
      const delBtn = document.createElement('button');
      delBtn.className = 'delete-btn';
      delBtn.innerHTML = '✕';
      delBtn.title = '删除';
      delBtn.onclick = () => removeVideo(index);

      li.appendChild(titleSpan);
      li.appendChild(delBtn);
      listEl.appendChild(li);
    });
  }

  function loadData() {
    chrome.storage.local.get(['videoQueue', 'batchInterval'], (result) => {
      renderList(result.videoQueue || []);
      if (result.batchInterval) {
        intervalInput.value = result.batchInterval;
      }
    });
  }

  function removeVideo(index) {
    chrome.storage.local.get(['videoQueue'], (result) => {
      let queue = result.videoQueue || [];
      queue.splice(index, 1);
      chrome.storage.local.set({ videoQueue: queue }, () => {
        renderList(queue);
      });
    });
  }

  exportBtn.addEventListener('click', () => {
    chrome.storage.local.get(['videoQueue'], (result) => {
      const queue = result.videoQueue || [];
      if (queue.length === 0) return;

      const dataStr = JSON.stringify(queue, null, 2);
      
      navigator.clipboard.writeText(dataStr).then(() => {
        const originalText = exportBtn.innerText;
        exportBtn.innerText = '已复制到剪贴板！';
        setTimeout(() => {
          exportBtn.innerText = originalText;
        }, 2000);

        // Clear queue after export
        chrome.storage.local.set({ videoQueue: [] }, () => {
          renderList([]);
        });
      }).catch(err => {
        console.error('Failed to copy text: ', err);
        alert('复制失败，请重试');
      });
    });
  });

  // Handle Summarize Current
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const currentTab = tabs[0];
    if (currentTab && currentTab.url && (currentTab.url.includes('youtube.com') || currentTab.url.includes('bilibili.com'))) {
      summarizeCurrentBtn.style.display = 'block';
      summarizeCurrentBtn.onclick = () => {
        const promptUrl = 'https://gemini.google.com/u/0/gem/df372934aec1?auto_prompt=' + encodeURIComponent(currentTab.url);
        chrome.tabs.create({ url: promptUrl });
      };
    }
  });

  // Handle Batch Summarize
  batchSummarizeBtn.addEventListener('click', () => {
    const interval = parseInt(intervalInput.value, 10) || 15;
    chrome.storage.local.set({ batchInterval: interval });
    
    // Change button state
    batchSummarizeBtn.disabled = true;
    batchSummarizeBtn.innerText = '发送中...';

    // Send message to background to start batch
    chrome.runtime.sendMessage({ action: 'startBatchProcess', interval: interval }, (response) => {
      // The background will handle the queue, we can just close popup or wait.
      // But let's just close popup to avoid UI state mismatch, or keep it open and let storage changes update UI.
      if (response && response.success) {
        window.close();
      }
    });
  });

  // Listen to storage changes to update UI if popup is kept open
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.videoQueue) {
      renderList(changes.videoQueue.newValue || []);
    }
  });

  loadData();
});
