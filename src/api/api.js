async function fetchDevToArticles() {
  const pageNumbers = [1, 2, 3, 4, 5];
  const responses = await Promise.all(
    pageNumbers.map((page) =>
      fetch(`https://dev.to/api/articles?username=&page=${page}&per_page=10`),
    ),
  );

  if (responses.some((response) => !response.ok)) {
    throw new Error('Failed to fetch posts from Dev.to');
  }

  const articlePages = await Promise.all(responses.map((response) => response.json()));
  return articlePages.flat();
}

function normalizeArticle(article) {
  const username = article.user?.username || `devto-user-${article.id}`;
  const userName = article.user?.name || 'Dev.to user';

  return {
    id: article.id,
    userId: username,
    userName,
    title: article.title,
    email: `${userName} (@${username})`,
    body: [
      article.description || 'No description available.',
      `Published: ${article.readable_publish_date || 'Unknown date'}`,
      article.tag_list?.length ? `Tags: ${article.tag_list.join(', ')}` : '',
      article.url ? `Read the full article on Dev.to: ${article.url}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
}

export async function fetchPosts() {
  try {
    const articles = await fetchDevToArticles();
    return articles.map(normalizeArticle);
  } catch (error) {
    console.error('Error fetching posts:', error);
    return [];
  }
}

export async function fetchUsers() {
  try {
    const posts = await fetchPosts();
    const usersByUsername = posts.reduce((users, post) => {
      if (!users[post.userId]) {
        users[post.userId] = {
          id: post.userId,
          name: post.userName,
          email: post.email,
          postsCount: 0,
        };
      }

      users[post.userId].postsCount += 1;
      return users;
    }, {});

    return Object.values(usersByUsername);
  } catch (error) {
    console.error('Error fetching users:', error);
    return [];
  }
}
