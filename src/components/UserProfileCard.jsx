/**
 * @typedef {{ id: string; title: string; subtitle: string; iconType: string }} Achievement
 * @typedef {{ posts: number; followers: number; following: number }} Stats
 * @typedef {{ id: string; title: string; subtitle: string; iconType: string; placeholder?: boolean }} Achievement
 * @typedef {{ posts: number | string; followers: number | string; following: number | string }} Stats
 * @typedef {{
 *   name: string;
 *   communityTag: string;
 *   bio: string;
 *   profileImage: string;
 *   stats: Stats;
 *   achievements: Achievement[];
 *   isEditing?: boolean;
 *   onFieldChange?: (field: string, value: string) => void;
 *   onAchievementChange?: (index: number, field: string, value: string) => void;
 *   onAddAchievement?: () => void;
 *   onRemoveAchievement?: (index: number) => void;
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

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="profile-icon-svg trophy-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 2h10v4a5 5 0 0 1-5 5 5 5 0 0 1-5-5V2Z" />
      <path d="M7 2H4a1 1 0 0 0-1 1v3a5 5 0 0 0 5 5" />
      <path d="M17 2h3a1 1 0 0 1 1 1v3a5 5 0 0 1-5 5" />
      <path d="M8 21h8" />
      <path d="M11 17h2" />
    </svg>
  );
}

function TimerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="profile-icon-svg timer-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13" r="7" />
      <path d="M12 10v3l2 2" />
      <path d="M9 2h6" />
      <path d="M12 2v4" />
    </svg>
  );
}

function AwardIcon() {
  return (
    <svg viewBox="0 0 24 24" className="profile-icon-svg award-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="9" r="6" />
      <path d="M12 15v6" />
      <path d="M7 21v-4" />
      <path d="M17 21v-4" />
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="profile-icon-svg shield-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

const achievementIconMap = {
  'Gold Medalist': TrophyIcon,
  'Record Holder': TimerIcon,
  'Finalist': AwardIcon,
  Captain: ShieldCheckIcon,
};

/**
 * @param {UserProfileProps} props
 */
function UserProfileCard({
  name,
  communityTag,
  bio,
  profileImage,
  stats,
  achievements,
  isEditing = false,
  onFieldChange = () => {},
  onAchievementChange = () => {},
  onAddAchievement = () => {},
  onRemoveAchievement = () => {},
  onAvatarChange = () => {},
}) {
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

  const achievementItems = achievements.length
    ? achievements
    : Array.from({ length: 2 }, (_, index) => ({ id: `placeholder-${index}`, placeholder: true }));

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
                />
              ) : (
                <h1>{name || ''}</h1>
              )}
              {isEditing ? (
                <input
                  className="profile-edit-input profile-edit-input--badge"
                  value={communityTag}
                  onChange={(event) => onFieldChange('communityTag', event.target.value)}
                  placeholder="@handle"
                />
              ) : (
                <span className="profile-badge">{communityTag || ''}</span>
              )}
            </div>
            {isEditing ? (
              <textarea
                className="profile-edit-textarea"
                value={bio}
                onChange={(event) => onFieldChange('bio', event.target.value)}
                placeholder="Tell the community about yourself..."
                rows={4}
              />
            ) : (
              <p className={`profile-bio${hasBio ? '' : ' profile-bio--empty'}`}>{bio || ''}</p>
            )}
          </div>
        </div>

        <div className="profile-stats-grid">
          <div className="profile-stat-card">
            <IconFrame>
              <FileTextIcon />
            </IconFrame>
            <div>
              <p className="stat-value">{statValues.posts}</p>
              <p className="stat-label">POSTS</p>
            </div>
          </div>
          <div className="profile-stat-card">
            <IconFrame>
              <UsersIcon />
            </IconFrame>
            <div>
              <p className="stat-value">{statValues.followers}</p>
              <p className="stat-label">FOLLOWERS</p>
            </div>
          </div>
          <div className="profile-stat-card">
            <IconFrame>
              <UserPlusIcon />
            </IconFrame>
            <div>
              <p className="stat-value">{statValues.following}</p>
              <p className="stat-label">FOLLOWING</p>
            </div>
          </div>
        </div>

        <div className="profile-achievements">
          <div className="achievements-header">ACHIEVEMENTS</div>
          <div className="achievements-grid">
            {achievementItems.map((achievement, index) => {
              if (achievement.placeholder) {
                return (
                  <div key={achievement.id} className="achievement-card achievement-card--empty">
                    <div className="achievement-icon-area" />
                    <div className="achievement-placeholder-lines">
                      <span />
                      <span />
                    </div>
                  </div>
                );
              }

              const Icon = achievementIconMap[achievement.iconType] || TrophyIcon;
              return (
                <div key={achievement.id} className="achievement-card achievement-card--editable">
                  <div className="achievement-icon-area">
                    <Icon />
                  </div>
                  <div className="achievement-edit-grid">
                    {isEditing ? (
                      <>
                        <input
                          className="achievement-field"
                          value={achievement.title}
                          onChange={(event) => onAchievementChange(index, 'title', event.target.value)}
                          placeholder="Achievement title"
                        />
                        <input
                          className="achievement-field"
                          value={achievement.subtitle}
                          onChange={(event) => onAchievementChange(index, 'subtitle', event.target.value)}
                          placeholder="Achievement subtitle"
                        />
                      </>
                    ) : (
                      <>
                        <p className="achievement-title">{achievement.title}</p>
                        <p className="achievement-subtitle">{achievement.subtitle}</p>
                      </>
                    )}
                  </div>
                  {isEditing && (
                    <button
                      type="button"
                      className="achievement-remove-btn"
                      onClick={() => onRemoveAchievement(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {isEditing && (
            <button type="button" className="achievement-add-btn" onClick={onAddAchievement}>
              + Add achievement
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export default UserProfileCard;
