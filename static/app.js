// Global state
let releaseNotes = [];
let currentCategory = 'all';
let searchQuery = '';

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    searchInput: document.getElementById('search-input'),
    notesFeed: document.getElementById('notes-feed'),
    loadingState: document.getElementById('loading-state'),
    emptyState: document.getElementById('empty-state'),
    errorState: document.getElementById('error-state'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    lastSyncTime: document.getElementById('last-sync-time'),
    
    // Tabs
    tabAll: document.getElementById('tab-all'),
    tabFeature: document.getElementById('tab-feature'),
    tabAnnouncement: document.getElementById('tab-announcement'),
    tabIssue: document.getElementById('tab-issue'),
    tabUpdate: document.getElementById('tab-update'),
    
    // Badges
    countAll: document.getElementById('count-all'),
    countFeature: document.getElementById('count-feature'),
    countAnnouncement: document.getElementById('count-announcement'),
    countIssue: document.getElementById('count-issue'),
    countUpdate: document.getElementById('count-update'),
    
    // Modal
    tweetModal: document.getElementById('tweet-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCounter: document.getElementById('char-counter'),
    copyTweetBtn: document.getElementById('copy-tweet-btn'),
    sendTweetBtn: document.getElementById('send-tweet-btn'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.querySelector('.toast-message')
};

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes(false);
    setupEventListeners();
});

// Setup Events
function setupEventListeners() {
    // Refresh buttons
    elements.refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    elements.retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search
    elements.searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderFeed();
    });
    
    // Categories Tabs
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(button => {
        button.addEventListener('click', (e) => {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            const clickedBtn = e.currentTarget;
            clickedBtn.classList.add('active');
            
            currentCategory = clickedBtn.dataset.category;
            renderFeed();
        });
    });
    
    // Tweet modal close
    elements.modalCloseBtn.addEventListener('click', closeTweetModal);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) closeTweetModal();
    });
    
    // Character limit counter for tweet composer
    elements.tweetTextarea.addEventListener('input', updateCharCounter);
    
    // Tweet actions
    elements.copyTweetBtn.addEventListener('click', copyTweetText);
    elements.sendTweetBtn.addEventListener('click', sendTweet);
    
    // Close modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !elements.tweetModal.classList.contains('hidden')) {
            closeTweetModal();
        }
    });
}

// Fetch Notes from Flask Backend
async function fetchReleaseNotes(forceRefresh = false) {
    showState('loading');
    elements.refreshBtn.classList.add('refreshing');
    elements.refreshBtn.disabled = true;
    
    const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
        }
        
        const result = await response.json();
        if (result.status === 'success') {
            releaseNotes = result.data;
            elements.lastSyncTime.textContent = result.last_fetched;
            updateTabCounts();
            renderFeed();
            showState('content');
        } else {
            throw new Error(result.message || 'Unknown server error');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        elements.errorMessage.textContent = `Error fetching data: ${error.message}`;
        showState('error');
    } finally {
        elements.refreshBtn.classList.remove('refreshing');
        elements.refreshBtn.disabled = false;
    }
}

// Manage States UI (Loading, Content, Error, Empty)
function showState(state) {
    elements.loadingState.classList.add('hidden');
    elements.emptyState.classList.add('hidden');
    elements.errorState.classList.add('hidden');
    elements.notesFeed.classList.add('hidden');
    
    if (state === 'loading') {
        elements.loadingState.classList.remove('hidden');
    } else if (state === 'empty') {
        elements.emptyState.classList.remove('hidden');
    } else if (state === 'error') {
        elements.errorState.classList.remove('hidden');
    } else if (state === 'content') {
        elements.notesFeed.classList.remove('hidden');
    }
}

// Update badges counts on tabs
function updateTabCounts() {
    const counts = {
        all: releaseNotes.length,
        Feature: 0,
        Announcement: 0,
        Issue: 0,
        Update: 0
    };
    
    releaseNotes.forEach(note => {
        if (counts.hasOwnProperty(note.category)) {
            counts[note.category]++;
        } else {
            counts.Update++; // Fallback for miscellaneous categories
        }
    });
    
    elements.countAll.textContent = counts.all;
    elements.countFeature.textContent = counts.Feature;
    elements.countAnnouncement.textContent = counts.Announcement;
    elements.countIssue.textContent = counts.Issue;
    elements.countUpdate.textContent = counts.Update;
}

// Render dynamic Feed list
function renderFeed() {
    elements.notesFeed.innerHTML = '';
    
    // Filter notes
    const filteredNotes = releaseNotes.filter(note => {
        const matchesCategory = currentCategory === 'all' || 
            note.category === currentCategory || 
            (currentCategory === 'Update' && !['Feature', 'Announcement', 'Issue'].includes(note.category));
            
        const matchesSearch = searchQuery === '' || 
            note.category.toLowerCase().includes(searchQuery) ||
            note.body_text.toLowerCase().includes(searchQuery) ||
            note.date.toLowerCase().includes(searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    if (filteredNotes.length === 0) {
        showState('empty');
        return;
    }
    
    showState('content');
    
    // Group notes by date
    const notesByDate = {};
    filteredNotes.forEach(note => {
        if (!notesByDate[note.date]) {
            notesByDate[note.date] = [];
        }
        notesByDate[note.date].push(note);
    });
    
    // Render groups
    Object.keys(notesByDate).forEach(date => {
        const groupContainer = document.createElement('div');
        groupContainer.className = 'notes-group';
        
        // Date Header
        const header = document.createElement('div');
        header.className = 'notes-date-header';
        
        const title = document.createElement('h2');
        title.textContent = date;
        
        const line = document.createElement('div');
        line.className = 'date-line';
        
        header.appendChild(title);
        header.appendChild(line);
        groupContainer.appendChild(header);
        
        // Grid cards
        const grid = document.createElement('div');
        grid.className = 'notes-grid';
        
        notesByDate[date].forEach(note => {
            const card = createNoteCard(note);
            grid.appendChild(card);
        });
        
        groupContainer.appendChild(grid);
        elements.notesFeed.appendChild(groupContainer);
    });
}

// Create a DOM note card element
function createNoteCard(note) {
    const card = document.createElement('div');
    
    // Set card class based on category
    let categoryClass = 'card-update';
    if (note.category === 'Feature') categoryClass = 'card-feature';
    else if (note.category === 'Announcement') categoryClass = 'card-announcement';
    else if (note.category === 'Issue') categoryClass = 'card-issue';
    
    card.className = `note-card ${categoryClass}`;
    
    // Card Header
    const cardHeader = document.createElement('div');
    cardHeader.className = 'note-card-header';
    
    const tag = document.createElement('span');
    tag.className = 'category-tag';
    tag.textContent = note.category;
    
    const timeSpan = document.createElement('span');
    timeSpan.className = 'note-date';
    // Format timestamp representation if needed, otherwise use raw date
    timeSpan.textContent = note.date;
    
    cardHeader.appendChild(tag);
    cardHeader.appendChild(timeSpan);
    
    // Card Body
    const cardBody = document.createElement('div');
    cardBody.className = 'note-card-body';
    cardBody.innerHTML = note.body_html;
    
    // Card Actions
    const cardActions = document.createElement('div');
    cardActions.className = 'note-card-actions';
    
    if (note.link) {
        const permalink = document.createElement('a');
        permalink.className = 'note-permalink';
        permalink.href = note.link;
        permalink.target = '_blank';
        permalink.rel = 'noopener noreferrer';
        permalink.innerHTML = `
            <span>Release Notes Docs</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="7" y1="17" x2="17" y2="7"></line>
                <polyline points="7 7 17 7 17 17"></polyline>
            </svg>
        `;
        cardActions.appendChild(permalink);
    }
    
    const tweetBtn = document.createElement('button');
    tweetBtn.className = 'btn btn-card-tweet';
    tweetBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
        <span>Tweet</span>
    `;
    tweetBtn.addEventListener('click', () => openTweetModal(note));
    cardActions.appendChild(tweetBtn);
    
    card.appendChild(cardHeader);
    card.appendChild(cardBody);
    card.appendChild(cardActions);
    
    return card;
}

// Open Tweet Modal with pre-configured text
function openTweetModal(note) {
    elements.tweetModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Stop background scrolling
    
    // Construct pre-filled tweet text
    // Format: 📢 BigQuery [Category] ([Date]): [Snippet] #BigQuery #GoogleCloud [Link]
    const emojiMap = {
        Feature: '🚀',
        Announcement: '📢',
        Issue: '⚠️',
        Update: '🔄'
    };
    const emoji = emojiMap[note.category] || '📢';
    const tagHeader = `${emoji} BigQuery ${note.category} (${note.date}): `;
    const hashtags = ' #BigQuery #GoogleCloud';
    const linkText = note.link ? ` ${note.link}` : '';
    
    // Character limits: 280 characters total
    // Calculate how much space is left for the text snippet
    const staticTextLength = tagHeader.length + hashtags.length + linkText.length;
    const availableSnippetLength = 280 - staticTextLength - 5; // buffer
    
    let snippet = note.body_text;
    if (snippet.length > availableSnippetLength) {
        snippet = snippet.substring(0, availableSnippetLength - 3) + '...';
    }
    
    const tweetText = `${tagHeader}"${snippet}"${hashtags}${linkText}`;
    elements.tweetTextarea.value = tweetText;
    updateCharCounter();
    elements.tweetTextarea.focus();
}

// Close Tweet Modal
function closeTweetModal() {
    elements.tweetModal.classList.add('hidden');
    document.body.style.overflow = '';
}

// Update Character Counter
function updateCharCounter() {
    const textLength = elements.tweetTextarea.value.length;
    elements.charCounter.textContent = `${textLength} / 280`;
    
    elements.charCounter.className = 'char-counter';
    if (textLength >= 260 && textLength < 280) {
        elements.charCounter.classList.add('warning');
    } else if (textLength >= 280) {
        elements.charCounter.classList.add('error');
    }
}

// Copy Tweet Content to Clipboard
async function copyTweetText() {
    const text = elements.tweetTextarea.value;
    try {
        await navigator.clipboard.writeText(text);
        showToast('Tweet copied to clipboard!');
    } catch (err) {
        console.error('Failed to copy text: ', err);
        // Fallback for older browsers
        elements.tweetTextarea.select();
        document.execCommand('copy');
        showToast('Tweet copied to clipboard!');
    }
}

// Open Tweet on Twitter (X Web Intent)
function sendTweet() {
    const text = elements.tweetTextarea.value;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'width=550,height=420,toolbar=0,status=0');
}

// Show Alert Toast
function showToast(message) {
    elements.toastMessage.textContent = message;
    elements.toast.classList.remove('hidden');
    
    setTimeout(() => {
        elements.toast.classList.add('hidden');
    }, 3000);
}
