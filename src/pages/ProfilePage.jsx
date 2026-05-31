import UserProfileCard from '../components/UserProfileCard';

const profileData = {
  name: 'Alexandra Kim',
  communityTag: '@alexandra_crestes',
  bio: 'Competitive swimmer, ocean lover, and data-driven athlete. 🏊‍♀️\nTraining for strength, speed, and the next championship.',
  profileImage: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
  stats: {
    posts: 124,
    followers: 8_240,
    following: 312,
  },
  achievements: [
    {
      id: 'a1',
      title: 'Gold Medalist',
      subtitle: '2023 Nationals 200m Free',
      iconType: 'Gold Medalist',
    },
    {
      id: 'a2',
      title: 'Record Holder',
      subtitle: '200m Fly Personal Best',
      iconType: 'Record Holder',
    },
    {
      id: 'a3',
      title: 'Finalist',
      subtitle: 'Multiple Top Tier Finals',
      iconType: 'Finalist',
    },
    {
      id: 'a4',
      title: 'Captain',
      subtitle: 'City Swim Team 2024',
      iconType: 'Captain',
    },
  ],
};

function ProfilePage() {
  return (
    <div className="profile-page-wrapper">
      <UserProfileCard {...profileData} />
    </div>
  );
}

export default ProfilePage;
