const cardSelectors = [
  // YouTube
  'ytd-rich-grid-media',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-rich-item-renderer', // 新版 ViewModel DOM
  // Bilibili
  '.bili-video-card',
  '.video-card-reco',
  '.feed-card',
  '.bili-video-card__wrap'
].join(', ');

// ==========================================
// 针对扩展热更新残留的清理机制
// ==========================================
// 因为你没有刷新 YouTube 页面，旧版脚本注入在 DOM 里的冗余按钮被新版 CSS 影响飞到了左上角。
// 我们在启动时强制清理掉所有旧版的僵尸按钮！
document.querySelectorAll('.summary-collector-btn').forEach(btn => {
  if (btn.id !== 'summary-collector-floating-btn') {
    btn.remove();
  }
});

// ==========================================
// 第一性原理重构：全局单例悬浮按钮 (Singleton Floating Button)
// ==========================================

// 确保只存在唯一一个悬浮按钮
let btn = document.getElementById('summary-collector-floating-btn');
if (!btn) {
  btn = document.createElement('button');
  btn.id = 'summary-collector-floating-btn';
  btn.className = 'summary-collector-btn';
  btn.innerHTML = '➕ 收集';
  btn.title = '加入高记忆度总结队列';
  document.body.appendChild(btn);
}

let activeCard = null;

document.addEventListener('mouseover', (e) => {
  if (e.target === btn || btn.contains(e.target)) return;

  // 识别 YouTube 悬浮播放器（可能是脱离了视频卡片的 Portal 弹层）
  const isHoveringPreviewPortal = e.target.closest('ytd-video-preview, ytd-inline-preview, #inline-preview-player');

  const card = e.target.closest(cardSelectors);
  
  if (card) {
    if (card !== activeCard) {
      btn.innerHTML = '➕ 收集';
      btn.style.backgroundColor = 'rgba(0, 0, 0, 0.85)';
      activeCard = card;
    }

    // 获取坐标定位
    let anchor = card.querySelector('.ytLockupViewModelContentImage, ytd-thumbnail, yt-image, a#thumbnail, .bili-video-card__image--wrap, .v-img, .bili-video-card__image');
    let rect = anchor ? anchor.getBoundingClientRect() : { width: 0, height: 0 };
    
    // 关键防御：当鼠标放在缩略图上时，YouTube 会播放预览并把原缩略图隐藏 (宽高变为 0)
    // 此时我们降级获取整个视频卡片的物理坐标
    if (rect.width === 0 || rect.height === 0) {
      rect = card.getBoundingClientRect();
    }

    if (rect.width > 0 && rect.height > 0) {
      btn.style.display = 'block';
      btn.style.left = `${rect.left + 8}px`;
      btn.style.top = `${rect.top + 8}px`;
    }
  } else if (isHoveringPreviewPortal && activeCard) {
    // 如果鼠标移入了脱离文档流的浮动播放器中，但我们知道它属于哪个视频
    // 保持按钮显示！
    let anchor = activeCard.querySelector('.ytLockupViewModelContentImage, ytd-thumbnail, yt-image, a#thumbnail, .bili-video-card__image--wrap, .v-img, .bili-video-card__image');
    let rect = anchor ? anchor.getBoundingClientRect() : { width: 0, height: 0 };
    if (rect.width === 0 || rect.height === 0) {
      rect = activeCard.getBoundingClientRect();
    }
    if (rect.width > 0 && rect.height > 0) {
      btn.style.display = 'block';
      btn.style.left = `${rect.left + 8}px`;
      btn.style.top = `${rect.top + 8}px`;
    }
  } else {
    // 鼠标真正离开了视频卡片，隐藏按钮
    btn.style.display = 'none';
    activeCard = null;
  }
});

// 滚动时隐藏按钮，停止滚动鼠标移动后恢复
document.addEventListener('scroll', () => {
  btn.style.display = 'none';
}, { capture: true, passive: true });

// 点击收集事件
btn.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();

  if (!activeCard) return;

  const titleEl = activeCard.querySelector('#video-title') || 
                  activeCard.querySelector('#video-title-link') || 
                  activeCard.querySelector('.ytLockupMetadataViewModelTitle') ||
                  activeCard.querySelector('.bili-video-card__info--tit') ||
                  activeCard.querySelector('a.title');
                  
  if (!titleEl) {
    alert('无法提取视频标题');
    return; 
  }
  
  let url = '';
  const anchorEl = activeCard.querySelector('a#thumbnail') || 
                   activeCard.querySelector('a.ytLockupViewModelContentImage') ||
                   activeCard.querySelector('.bili-video-card__image--link') ||
                   activeCard.querySelector('a[href*="/video/"]') ||
                   activeCard.querySelector('a');
  if (anchorEl) {
    url = anchorEl.href;
  } else {
    url = titleEl.href;
  }
  
  const title = titleEl.innerText.trim() || titleEl.textContent.trim();

  const urlObj = new URL(url);
  let cleanUrl = urlObj.origin + urlObj.pathname;
  if (urlObj.hostname.includes('youtube.com') && urlObj.pathname.startsWith('/watch')) {
    const v = urlObj.searchParams.get('v');
    if (v) cleanUrl += '?v=' + v;
  }
  // For Bilibili, the pathname usually contains the BV id, so origin + pathname is enough.

  chrome.runtime.sendMessage({
    action: 'addVideo',
    video: { title, url: cleanUrl }
  }, (response) => {
    if (response && response.success) {
      btn.innerHTML = '✅ 已收集';
      btn.style.backgroundColor = '#4CAF50';
    } else if (response && response.reason === 'duplicate') {
      btn.innerHTML = '✅ 已在队列';
      btn.style.backgroundColor = '#4CAF50';
    }
  });
});
