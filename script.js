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

    // Initial default sort layout (Earliest Date First)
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
            
            // Fix: Update the text dynamically right away instead of using location.reload()
            updateCardTimestampText(recipeCard);
            
            // Re-run the active sort so the newly updated date snaps to its correct sorted spot
            ascending = !ascending; 
            toggleSortOrder();
        }
    }
});

// =========================================================================
// ARTIST UPLOAD PLAYLISTS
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

// =========================================================================
// CONFIGURATION
// =========================================================================
const VIDEOS_PER_ARTIST = 3;
const WORKER_URL = "https://art-youtube-proxy.tpaintedowl.workers.dev/";

// =========================================================================
// LOAD ARTIST VIDEOS
// =========================================================================
async function loadLatestVideos() {
  const videoFeed = document.getElementById('youtube-video-container');
  if (!videoFeed) {
    console.error("Artist feed error: #youtube-video-container not found.");
    return;
  }

  videoFeed.innerHTML = '<p class="youtube-feed-message">Loading videos...</p>';
  let allVideos = [];

  try {
    for (const artist of ARTIST_PLAYLISTS) {
      const url = `${WORKER_URL}?playlistId=${encodeURIComponent(artist.id)}&maxResults=${VIDEOS_PER_ARTIST}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Worker returned HTTP ${response.status} for ${artist.name}`);
      }

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error.message || JSON.stringify(data.error));
      }

      const items = data.items || [];
      for (const item of items) {
        const snippet = item.snippet;
        if (!snippet || !snippet.resourceId) continue;

        allVideos.push({
          artist: artist.name,
          title: snippet.title,
          videoId: snippet.resourceId.videoId,
          publishedAt: snippet.publishedAt,
          thumbnail:
            snippet.thumbnails.maxres?.url ||
            snippet.thumbnails.high?.url ||
            snippet.thumbnails.medium?.url ||
            snippet.thumbnails.default?.url ||
            ""
        });
      }
    }

    // Sort newest first
    allVideos.sort(function (a, b) {
      return new Date(b.publishedAt) - new Date(a.publishedAt);
    });

    console.log('Artist videos loaded:', allVideos.length);

    if (allVideos.length === 0) {
      videoFeed.innerHTML = '<p class="youtube-feed-message">No YouTube videos could be loaded.</p>';
      return;
    }

    videoFeed.innerHTML = '';

    for (const video of allVideos) {
      videoFeed.appendChild(createVideoCard(video, false));
    }

    initializeYouTubeScroll(videoFeed);

  } catch (error) {
    console.error("Failed to load artist videos:", error);
    videoFeed.innerHTML = '<p class="youtube-feed-message">Unable to load YouTube videos. Check the browser console.</p>';
  }
}
// =========================================================================
// BUILD VIDEO CARD
// =========================================================================
function createVideoCard(video) {
  const card = document.createElement('a');
  card.className = 'youtube-video-card';
  card.href = `https://youtube.com{video.videoId}`;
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
// HORIZONTAL SCROLL ARROWS
// =========================================================================
function initializeYouTubeScroll(container) {
  const leftBtn = document.querySelector('.youtube-scroll-left');
  const rightBtn = document.querySelector('.youtube-scroll-right');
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
// INITIALIZE ON PAGE LOAD
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadLatestVideos();
});
// =========================================================================
// LOAD ARTIST VIDEOS
// =========================================================================
async function loadLatestVideos() {
  const videoFeed = document.getElementById('youtube-video-container');
  if (!videoFeed) {
    console.error('Artist feed error: #youtube-video-container not found.');
    return;
  }

  videoFeed.innerHTML = '<p class="youtube-feed-message">Loading videos...</p>';
  let allVideos = [];

  try {
    for (const artist of ARTIST_PLAYLISTS) {
      const url = `${WORKER_URL}?playlistId=${encodeURIComponent(artist.id)}&maxResults=${VIDEOS_PER_ARTIST}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`Worker returned HTTP ${response.status} for ${artist.name}`);
      }

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error.message || JSON.stringify(data.error));
      }

      const items = data.items || [];
      for (const item of items) {
        const snippet = item.snippet;
        if (!snippet || !snippet.resourceId) continue;

        allVideos.push({
          artist: artist.name,
          title: snippet.title,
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
    }

    // Sort newest first
    allVideos.sort(function (a, b) {
      return new Date(b.publishedAt) - new Date(a.publishedAt);
    });

    console.log('Artist videos loaded:', allVideos.length);

    if (allVideos.length === 0) {
      videoFeed.innerHTML = '<p class="youtube-feed-message">No YouTube videos could be loaded.</p>';
      return;
    }

    videoFeed.innerHTML = '';
    for (const video of allVideos) {
      videoFeed.appendChild(createVideoCard(video));
    }

    initializeYouTubeScroll(videoFeed);
  } catch (error) {
    console.error('Failed to load artist videos:', error);
    videoFeed.innerHTML = '<p class="youtube-feed-message">Unable to load YouTube videos. Check the browser console.</p>';
  }
}

// =========================================================================
// BUILD VIDEO CARD
// =========================================================================
function createVideoCard(video) {
  const card = document.createElement('a');
  card.className = 'youtube-video-card';
  card.href = 'https://www.youtube.com' + '/watch?v=' + video.videoId;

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
// HORIZONTAL SCROLL ARROWS
// =========================================================================
function initializeYouTubeScroll(container) {
  const leftBtn = document.querySelector('.youtube-scroll-left');
  const rightBtn = document.querySelector('.youtube-scroll-right');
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
// INITIALIZE ON PAGE LOAD
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadLatestVideos();
});
