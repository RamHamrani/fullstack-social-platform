const API = "http://127.0.0.1:5000";
const usersGrid = document.getElementById("users-grid");
const searchInput = document.getElementById("search-input");
const searchButton = document.getElementById("search-btn");
const profileSection = document.getElementById("profile");

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value ?? "";
  return div.innerHTML;
}

function usernameFromUser(user) {
  return user.email ? user.email.split("@")[0] : `user-${user.id}`;
}

function avatarUrl(user) {
  const seed = user?.avatar_seed || user?.name || user?.email || user?.id || 'anonymous';
  const style = user?.avatar_style || 'initials';
  return `https://api.dicebear.com/8.x/${encodeURIComponent(style)}/svg?seed=${encodeURIComponent(seed)}`;
}

function renderPosts(posts) {
  if (!posts.length) {
    return "<p>No posts yet.</p>";
  }

  return posts.map(post => `
    <article class="post-card">
      <h4>${escapeHtml(post.title)}</h4>
      <p>${escapeHtml(post.body)}</p>
    </article>
  `).join("");
}

function renderSelectedProfile(user, posts) {
  profileSection.innerHTML = `
    <div class="profile-header">
      <img id="profile-picture" src="${avatarUrl(user)}" alt="User avatar" />
      <div class="profile-info">
        <h2 id="name">${escapeHtml(user.name)}</h2>
        <p><strong>ID:</strong> <span id="user-id">${escapeHtml(user.id)}</span></p>
        <p><strong>Username:</strong> <span id="username">${escapeHtml(usernameFromUser(user))}</span></p>
        <p><strong>Email:</strong> <span id="email">${escapeHtml(user.email)}</span></p>
        <p><strong>Bio:</strong> <span id="bio">${escapeHtml(user.name)} is a registered blog user in the local database.</span></p>
      </div>
    </div>
    <h3>Posts</h3>
    <div id="posts">
      ${renderPosts(posts)}
    </div>
  `;
}

async function loadProfile(user) {
  try {
    const response = await fetch(`${API}/api/users/${encodeURIComponent(user.id)}/posts`);
    const posts = await response.json();

    if (!response.ok) {
      throw new Error(posts.error || `Server error: ${response.status}`);
    }

    renderSelectedProfile(user, posts);
  } catch (error) {
    profileSection.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
  }
}

function renderUsers(users) {
  if (!users.length) {
    usersGrid.innerHTML = "<p>No users found.</p>";
    return;
  }

  usersGrid.innerHTML = "";

  users.forEach(user => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "user-tile";
    tile.innerHTML = `
      <img src="${avatarUrl(user)}" alt="">
      <span class="user-tile-text">
        <strong>${escapeHtml(user.name)}</strong>
        <span>${escapeHtml(usernameFromUser(user))}</span>
      </span>
    `;
    tile.addEventListener("click", () => loadProfile(user));
    usersGrid.appendChild(tile);
  });
}

async function loadUsers(query = "") {
  usersGrid.innerHTML = "<p>Loading users...</p>";

  try {
    const response = await fetch(`${API}/api/users/search?q=${encodeURIComponent(query)}`);
    const users = await response.json();

    if (!response.ok) {
      throw new Error(users.error || `Server error: ${response.status}`);
    }

    renderUsers(users);
  } catch (error) {
    usersGrid.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
  }
}

searchButton.addEventListener("click", () => {
  const query = searchInput.value.trim();
  loadUsers(query);
});

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    const query = searchInput.value.trim();
    loadUsers(query);
  }
});

loadUsers();
