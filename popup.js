document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('video-list');
  const countEl = document.getElementById('count-badge');
  const copySelectedBtn = document.getElementById('copy-selected-btn');
  const deleteSelectedBtn = document.getElementById('delete-selected-btn');
  const summarizeCurrentBtn = document.getElementById('summarize-current-btn');
  const batchSummarizeBtn = document.getElementById('batch-summarize-btn');
  const intervalInput = document.getElementById('interval-input');
  const selectAllCheckbox = document.getElementById('select-all-checkbox');
  const listControls = document.querySelector('.list-controls');

  selectAllCheckbox.addEventListener('change', (e) => {
    const checkboxes = document.querySelectorAll('.video-checkbox');
    checkboxes.forEach(cb => {
      cb.checked = e.target.checked;
    });
  });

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
      copySelectedBtn.disabled = true;
      deleteSelectedBtn.disabled = true;
      batchSummarizeBtn.disabled = true;
      listControls.style.display = 'none';
      return;
    }

    copySelectedBtn.disabled = false;
    deleteSelectedBtn.disabled = false;
    batchSummarizeBtn.disabled = false;
    listControls.style.display = 'flex';
    selectAllCheckbox.checked = true;

    queue.forEach((video, index) => {
      const li = document.createElement('li');
      
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'video-checkbox';
      checkbox.value = index;
      checkbox.checked = true; // Default selected

      checkbox.addEventListener('change', () => {
        const allCheckboxes = document.querySelectorAll('.video-checkbox');
        const allChecked = Array.from(allCheckboxes).every(cb => cb.checked);
        selectAllCheckbox.checked = allChecked;
      });

      const titleSpan = document.createElement('span');
      titleSpan.className = 'video-title';
      titleSpan.innerText = video.title;
      titleSpan.title = video.title; // hover to see full
      
      const delBtn = document.createElement('button');
      delBtn.className = 'delete-btn';
      delBtn.innerHTML = '✕';
      delBtn.title = '删除';
      delBtn.onclick = () => removeVideo(index);

      li.appendChild(checkbox);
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

  function getSelectedIndices() {
    const checkboxes = document.querySelectorAll('.video-checkbox:checked');
    return Array.from(checkboxes).map(cb => parseInt(cb.value, 10));
  }

  copySelectedBtn.addEventListener('click', () => {
    chrome.storage.local.get(['videoQueue'], (result) => {
      const queue = result.videoQueue || [];
      const selectedIndices = getSelectedIndices();
      if (selectedIndices.length === 0) {
        alert('请至少选择一个视频');
        return;
      }
      
      const selectedVideos = selectedIndices.map(i => queue[i]);
      const dataStr = JSON.stringify(selectedVideos, null, 2);
      
      navigator.clipboard.writeText(dataStr).then(() => {
        const originalText = copySelectedBtn.innerText;
        copySelectedBtn.innerText = '已复制！';
        setTimeout(() => {
          copySelectedBtn.innerText = originalText;
        }, 2000);
      }).catch(err => {
        console.error('Failed to copy text: ', err);
        alert('复制失败，请重试');
      });
    });
  });

  deleteSelectedBtn.addEventListener('click', () => {
    chrome.storage.local.get(['videoQueue'], (result) => {
      const queue = result.videoQueue || [];
      const selectedIndices = getSelectedIndices();
      if (selectedIndices.length === 0) {
        alert('请至少选择一个视频');
        return;
      }

      const newQueue = queue.filter((_, idx) => !selectedIndices.includes(idx));
      
      chrome.storage.local.set({ videoQueue: newQueue }, () => {
        renderList(newQueue);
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

    const selectedIndices = getSelectedIndices();
    if (selectedIndices.length === 0) {
      alert('请至少选择一个视频');
      return;
    }

    chrome.storage.local.get(['videoQueue'], (result) => {
      const queue = result.videoQueue || [];
      const selectedVideos = selectedIndices.map(i => queue[i]);

      // Change button state
      batchSummarizeBtn.disabled = true;
      batchSummarizeBtn.innerText = '发送中...';

      // Send selected videos to background
      chrome.runtime.sendMessage({
        action: 'startBatchProcess',
        interval: interval,
        videos: selectedVideos
      }, (response) => {
        if (response && response.success) {
          window.close();
        }
      });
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
