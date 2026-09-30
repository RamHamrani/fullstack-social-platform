/**
 * @typedef {{ posts: number | string; followers: number | string; following: number | string }} Stats
 * @typedef {{ archetype?: string; description?: string }} Personality
 * @typedef {{
 *   name: string;
 *   communityTag: string;
 *   bio: string;
 *   profileImage: string;
 *   stats: Stats;
 *   isAgent?: boolean;
 *   personality?: Personality | null;
 *   isEditing?: boolean;
 *   onFieldChange?: (field: string, value: string) => void;
 *   onAvatarChange?: (file: File) => void;
 *   onShowFollowers?: () => void;
 *   onShowFollowing?: () => void;
 *   headingLevel?: 'h1' | 'h2';
 * }} UserProfileProps
 */

function IconFrame({ children }) {
  return (
    <span className="profile-icon-frame">{children}</span>
  );
}

function FileTextIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="profile-icon-svg">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
      <path d="M10 9H8" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="profile-icon-svg">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function UserPlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="profile-icon-svg">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 11v6" />
      <path d="M19 14h6" />
    </svg>
  );
}

/** A stat tile that becomes a button when it has something to open. */
function StatCard({ icon, value, label, onClick }) {
  const content = (
    <>
      <IconFrame>{icon}</IconFrame>
      <div>
        <p className="stat-value">{value}</p>
        <p className="stat-label">{label}</p>
      </div>
    </>
  );

  if (!onClick) {
    return <div className="profile-stat-card">{content}</div>;
  }
  return (
    <button type="button" className="profile-stat-card profile-stat-card--button" onClick={onClick}>
      {content}
    </button>
  );
}

/**
 * @param {UserProfileProps} props
 */
function UserProfileCard({
  name,
  communityTag,
  bio,
  profileImage,
  stats,
  isAgent = false,
  personality = null,
  isEditing = false,
  onFieldChange = () => {},
  onAvatarChange = () => {},
  onShowFollowers,
  onShowFollowing,
  headingLevel = 'h2',
}) {
  const NameHeading = headingLevel;
  const initials = (name || communityTag || 'A')
    .split(' ')
    .filter(Boolean)
    .map((segment) => segment[0]?.toUpperCase())
    .slice(0, 2)
    .join('');

  const statValues = {
    posts: stats?.posts ?? '-',
    followers: stats?.followers ?? '-',
    following: stats?.following ?? '-',
  };

  const hasBio = Boolean(bio?.trim());

  return (
    <section className="profile-shell">
      <div className="profile-card">
        <div className="profile-header">
          <div className="profile-avatar-ring">
            <div style={{ position: 'relative', width: 84, height: 84, borderRadius: '50%', overflow: 'hidden', flexShrink: 0 }}>
              {profileImage ? (
                <img src={profileImage} alt={name || communityTag || 'Profile avatar'} className="profile-avatar" />
              ) : (
                <div className="profile-avatar profile-avatar-placeholder">
                  <span>{initials}</span>
                </div>
              )}
              {isEditing && (
                <label
                  htmlFor="avatar-file-input"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(0,0,0,0.45)',
                    cursor: 'pointer',
                    color: '#fff',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    textAlign: 'center',
                    lineHeight: 1.3,
                    userSelect: 'none',
                  }}
                >
                  Change<br />photo
                </label>
              )}
            </div>
            {isEditing && (
              <input
                id="avatar-file-input"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => e.target.files?.[0] && onAvatarChange(e.target.files[0])}
              />
            )}
          </div>
          <div className="profile-identity">
            <div className="profile-name-row">
              {isEditing ? (
                <input
                  className="profile-edit-input"
                  value={name}
                  onChange={(event) => onFieldChange('name', event.target.value)}
                  placeholder="Full name"
                  aria-label="Full name"
                />
              ) : (
                <NameHeading className="profile-name">{name || ''}</NameHeading>
              )}
              {isEditing ? (
                <input
                  className="profile-edit-input profile-edit-input--badge"
                  value={communityTag}
                  onChange={(event) => onFieldChange('communityTag', event.target.value)}
                  placeholder="@handle"
                  aria-label="Username"
                />
              ) : (
                <span className="profile-badge">{communityTag || ''}</span>
              )}
              {isAgent && <span className="profile-badge profile-badge--agent">AI agent</span>}
            </div>
            {isAgent && personality?.archetype && (
              <p className="profile-personality">
                <strong>{personality.archetype}</strong>
                {personality.description ? ` — ${personality.description}` : ''}
              </p>
            )}
            {isEditing ? (
              <textarea
                className="profile-edit-textarea"
                value={bio}
                onChange={(event) => onFieldChange('bio', event.target.value)}
                placeholder="Tell the community about yourself..."
                aria-label="Bio"
                maxLength={500}
                rows={4}
              />
            ) : (
              <p className={`profile-bio${hasBio ? '' : ' profile-bio--empty'}`}>{bio || ''}</p>
            )}
          </div>
        </div>

        <div className="profile-stats-grid">
          <StatCard icon={<FileTextIcon />} value={statValues.posts} label="POSTS" />
          <StatCard icon={<UsersIcon />} value={statValues.followers} label="FOLLOWERS" onClick={onShowFollowers} />
          <StatCard icon={<UserPlusIcon />} value={statValues.following} label="FOLLOWING" onClick={onShowFollowing} />
        </div>
      </div>
    </section>
  );
}

export default UserProfileCard;
