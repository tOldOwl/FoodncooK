// Keep track of the current sort direction
let ascending = true;

// 1. Core Sorting Function (Triggered by your HTML button)
function toggleSortOrder() {
    const gridRow = document.querySelector('.grid-row');
    if (!gridRow) return;
    
    const recipes = Array.from(gridRow.querySelectorAll('.recipe'));
    const button = document.getElementById('sortBtn');

    recipes.sort((recipeA, recipeB) => {
        const dateStrA = recipeA.getAttribute('data-date') || "";
        const dateStrB = recipeB.getAttribute('data-date') || "";

        if (!dateStrA) return 1;
        if (!dateStrB) return -1;

        const timeA = new Date(dateStrA).getTime() || 0;
        const timeB = new Date(dateStrB).getTime() || 0;

        return ascending ? timeA - timeB : timeB - timeA;
    });

    // Clear and re-append elements safely
    gridRow.innerHTML = '';
    recipes.forEach(recipe => {
        gridRow.appendChild(recipe);
        updateCardTimestampText(recipe);
    });

    // Toggle button direction state and text
    ascending = !ascending;
    if (button) {
        button.textContent = ascending ? "Sort: Oldest First" : "Sort: Newest First";
    }
}

// Helper function to handle text generation so code isn't duplicated
function updateCardTimestampText(recipe) {
    const dateValue = recipe.getAttribute('data-date');
    const timestampElement = recipe.querySelector('.timestamp');
    if (timestampElement) {
        timestampElement.style.cursor = 'pointer'; 
        if (dateValue && dateValue.trim() !== "") {
            timestampElement.textContent = `>LAST MADE: ${dateValue.toUpperCase()}<`;
        } else {
            timestampElement.textContent = ">LAST MADE: NEVER<";
        }
    }
}

// 2. Page Load Initializer
document.addEventListener("DOMContentLoaded", function() {
    const gridRow = document.querySelector('.grid-row');
    if (!gridRow) return;

    const recipes = Array.from(gridRow.querySelectorAll('.recipe'));

    // Load saved dates from LocalStorage using Title as key
    recipes.forEach(recipe => {
        const titleElement = recipe.querySelector('.title');
        if (titleElement) {
            const recipeTitle = titleElement.textContent.trim();
            const savedDate = localStorage.getItem(recipeTitle);
            if (savedDate) {
                recipe.setAttribute('data-date', savedDate);
            }
        }
        updateCardTimestampText(recipe);
    });

    // Initial default sort layout (Newest Date First)
    recipes.sort((recipeA, recipeB) => {
        const dateStrA = recipeA.getAttribute('data-date') || "";
        const dateStrB = recipeB.getAttribute('data-date') || "";
        if (!dateStrA) return 1;
        if (!dateStrB) return -1;
        const timeA = new Date(dateStrA).getTime() || 0;
        const timeB = new Date(dateStrB).getTime() || 0;
        return timeB - timeA;
    });

    gridRow.innerHTML = '';
    recipes.forEach(recipe => gridRow.appendChild(recipe));
});

// 3. Handles clicking the timestamp string to open the popup edit box
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('timestamp')) {
        const recipeCard = e.target.closest('.recipe');
        if (!recipeCard) return;

        const titleElement = recipeCard.querySelector('.title');
        const currentRawDate = recipeCard.getAttribute('data-date') || "";
        if (!titleElement) return;

        const recipeTitle = titleElement.textContent.trim();
        const newDate = prompt(`Enter a new "Last Made" date for ${recipeTitle}:`, currentRawDate);

        if (newDate !== null) {
            localStorage.setItem(recipeTitle, newDate);
            recipeCard.setAttribute('data-date', newDate);
            
            updateCardTimestampText(recipeCard);
            
            // Re-run the active sort so the newly updated date snaps to its correct sorted spot
            ascending = !ascending; 
            toggleSortOrder();
        }
    }
});

// =========================================================================
// PLAYLIST & SEARCH CONFIGURATION
// =========================================================================
const ARTIST_PLAYLISTS = [
  { name: 'Food Wishes', id: 'UURIZtPl9nb9RiXc9btSTQNw' },
  { name: 'Brian Lagerstrom', id: 'UUn5fhcGRrCvrmFibPbT6q1A' },
  { name: 'Sam the Cooking Guy', id: 'UUbRj3Tcy1Zoz3rcf83nW5kw' },
  { name: 'Natashas Kitchen', id: 'UU-pC1xsFPzcrL09DaW4jlBA' },
  { name: 'boozeontherocks', id: 'UUZGQOB0VHgcP3poqSzj_X3w' },
  { name: 'TastingHistory', id: 'UUsaGKqPZnGp_7N80hcHySGQ' },
  { name: 'SpainonaFork', id: 'UURmRqmB5uzpx7wWYEVVdCNw' }
];

const MISC_SEARCH_TOPICS = [
  'cooking techniques',
  'food science',
  'street food recipe',
  'culinary history'
];

const VIDEOS_PER_CHANNEL = 3;
const VIDEOS_PER_TOPIC = 4;
const WORKER_URL = "https://art-youtube-proxy.tpaintedowl.workers.dev/";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// =========================================================================
// CACHE & TEXT HELPERS
// =========================================================================
async function fetchWithCache(url) {
  const cacheKey = `yt_feed_${url}`;
  const cached = localStorage.getItem(cacheKey);

  if (cached) {
    try {
      const { timestamp, data } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_TTL_MS) {
        return data;
      }
    } catch {
      localStorage.removeItem(cacheKey);
    }
  }

  const response = await fetch(url);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error.message || JSON.stringify(data.error));
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data }));
  } catch (e) {
    console.warn("LocalStorage full, skipping cache write:", e);
  }

  return data;
}

// Decodes HTML entities like &amp; or &#39; returned by YouTube search snippets
function decodeHtml(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = str || '';
  return txt.value;
}

// =========================================================================
// 1. LOAD CHANNEL PLAYLIST FEED (TOP BAR)
// =========================================================================
async function loadYouTubeFeed(playlists, containerId) {
  const videoFeed = document.getElementById(containerId);
  if (!videoFeed) {
    console.error(`Feed error: #${containerId} not found.`);
    return;
  }

  videoFeed.innerHTML = '<p class="youtube-feed-message">Loading videos...</p>';
  let allVideos = [];

  for (const channel of playlists) {
    try {
      const url = `${WORKER_URL}?playlistId=${encodeURIComponent(channel.id)}&maxResults=${VIDEOS_PER_CHANNEL}`;
      const data = await fetchWithCache(url);

      const items = data.items || [];
      for (const item of items) {
        const snippet = item.snippet;
        if (!snippet || !snippet.resourceId) continue;

        allVideos.push({
          artist: channel.name,
          title: decodeHtml(snippet.title),
          videoId: snippet.resourceId.videoId,
          publishedAt: snippet.publishedAt,
          thumbnail:
            snippet.thumbnails?.maxres?.url ||
            snippet.thumbnails?.high?.url ||
            snippet.thumbnails?.medium?.url ||
            snippet.thumbnails?.default?.url ||
            ''
        });
      }
    } catch (error) {
      console.warn(`Skipped channel "${channel.name}":`, error.message);
    }
  }

  allVideos.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  if (allVideos.length === 0) {
    videoFeed.innerHTML = '<p class="youtube-feed-message">Unable to load YouTube videos right now.</p>';
    return;
  }

  videoFeed.innerHTML = '';
  for (const video of allVideos) {
    videoFeed.appendChild(createVideoCard(video));
  }

  initializeYouTubeScroll(videoFeed);
}

// =========================================================================
// 2. LOAD TOPIC SEARCH FEED (BOTTOM BAR)
// =========================================================================
async function loadYouTubeSearchFeed(topics, containerId) {
  const videoFeed = document.getElementById(containerId);
  if (!videoFeed) {
    console.error(`Search feed error: #${containerId} not found.`);
    return;
  }

  videoFeed.innerHTML = '<p class="youtube-feed-message">Searching food &amp; cooking videos...</p>';
  let allVideos = [];
  const seenVideoIds = new Set();

  for (const topic of topics) {
    try {
      const url = `${WORKER_URL}?q=${encodeURIComponent(topic)}&maxResults=${VIDEOS_PER_TOPIC}`;
      const data = await fetchWithCache(url);

      const items = data.items || [];
      for (const item of items) {
        const videoId = item.id?.videoId;
        const snippet = item.snippet;
        if (!videoId || !snippet || seenVideoIds.has(videoId)) continue;

        seenVideoIds.add(videoId);
        allVideos.push({
          artist: decodeHtml(snippet.channelTitle || topic),
          title: decodeHtml(snippet.title),
          videoId: videoId,
          publishedAt: snippet.publishedAt,
          thumbnail:
            snippet.thumbnails?.maxres?.url ||
            snippet.thumbnails?.high?.url ||
            snippet.thumbnails?.medium?.url ||
            snippet.thumbnails?.default?.url ||
            ''
        });
      }
    } catch (error) {
      console.warn(`Skipped topic "${topic}":`, error.message);
    }
  }

  allVideos.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  if (allVideos.length === 0) {
    videoFeed.innerHTML = '<p class="youtube-feed-message">Topic videos temporarily rate-limited. Try again later.</p>';
    return;
  }

  videoFeed.innerHTML = '';
  for (const video of allVideos) {
    videoFeed.appendChild(createVideoCard(video));
  }

  initializeYouTubeScroll(videoFeed);
}

// =========================================================================
// 3. BUILD VIDEO CARD
// =========================================================================
function createVideoCard(video) {
  const card = document.createElement('a');
  card.className = 'youtube-video-card';
  card.href = "https://www.youtube.com/watch?v=" + video.videoId;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  const formattedDate = video.publishedAt
    ? new Date(video.publishedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : '';

  card.innerHTML = `
    <div class="youtube-video-title">${video.title}</div>
    <img src="${video.thumbnail}" alt="${video.title}" loading="lazy">
    <div class="youtube-video-meta">
      <div class="youtube-video-artist">${video.artist}</div>
      <div class="youtube-video-date">${formattedDate}</div>
    </div>
  `;

  return card;
}

// =========================================================================
// 4. HORIZONTAL SCROLL ARROWS
// =========================================================================
function initializeYouTubeScroll(container) {
  const wrapper = container.closest('.youtube-feed-wrapper');
  if (!wrapper) return;

  const leftBtn = wrapper.querySelector('.youtube-scroll-left');
  const rightBtn = wrapper.querySelector('.youtube-scroll-right');
  const scrollAmount = 320;

  if (leftBtn) {
    leftBtn.addEventListener('click', () => {
      container.scrollBy({ left: -scrollAmount, behavior: 'smooth' });
    });
  }

  if (rightBtn) {
    rightBtn.addEventListener('click', () => {
      container.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    });
  }
}

// =========================================================================
// 5. INITIALIZE BOTH FEEDS ON PAGE LOAD
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadYouTubeFeed(ARTIST_PLAYLISTS, 'youtube-video-container');
  loadYouTubeSearchFeed(MISC_SEARCH_TOPICS, 'youtube-misc-container');
});
