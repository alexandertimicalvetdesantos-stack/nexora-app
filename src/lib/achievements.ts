export type AchievementTier = 'Locked' | 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface AchievementMetrics {
  postsCount: number;
  reelsCount: number;
  storiesCount: number;
  notesCount: number;
  friendsCount: number;
  totalLikes: number;
  totalComments: number;
  totalSaves: number;
  communitiesCount: number;
  accountDays: number;
  milestonesCount: number;
  twoFactorEnabled: boolean;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  category: 'Creator' | 'Social' | 'Community' | 'Security' | 'Consistency';
  metricLabel: string;
  currentValue: number;
  tiers: [number, number, number, number]; // Bronze, Silver, Gold, Platinum
  tier: AchievementTier;
  nextTarget: number | null;
  progressPct: number;
  xpEarned: number;
}

export interface AchievementSummary {
  totalXp: number;
  level: number;
  levelTitle: string;
  nextLevelXp: number;
  levelProgressPct: number;
  unlockedCount: number;
  platinumCount: number;
  items: AchievementItem[];
}

const TIER_NAMES: AchievementTier[] = ['Locked', 'Bronze', 'Silver', 'Gold', 'Platinum'];
const TIER_XP = [0, 40, 100, 220, 450];

function evaluateAchievement(def: {
  id: string;
  title: string;
  description: string;
  category: AchievementItem['category'];
  metricLabel: string;
  currentValue: number;
  tiers: [number, number, number, number];
}): AchievementItem {
  const val = Math.max(0, Math.floor(def.currentValue));
  let tierIdx = 0;
  for (let i = 0; i < def.tiers.length; i += 1) {
    if (val >= def.tiers[i]) {
      tierIdx = i + 1;
    }
  }
  const tier = TIER_NAMES[tierIdx];
  const nextTarget = tierIdx < def.tiers.length ? def.tiers[tierIdx] : null;
  const prevTarget = tierIdx > 0 ? def.tiers[tierIdx - 1] : 0;
  const progressPct =
    nextTarget === null
      ? 100
      : Math.min(100, Math.max(0, Math.round(((val - prevTarget) / Math.max(1, nextTarget - prevTarget)) * 100)));

  return {
    ...def,
    currentValue: val,
    tier,
    nextTarget,
    progressPct,
    xpEarned: TIER_XP[tierIdx],
  };
}

function getLevelTitle(level: number): string {
  if (level >= 15) return 'NEXORA Legend';
  if (level >= 10) return 'Super Creator';
  if (level >= 7) return 'Luminary';
  if (level >= 5) return 'Trailblazer';
  if (level >= 3) return 'Connector';
  return 'Explorer';
}

export function computeUserAchievements(m: AchievementMetrics): AchievementSummary {
  const items: AchievementItem[] = [
    evaluateAchievement({
      id: 'creator_voice',
      title: 'NEXORA Storyteller',
      description: 'Publish original posts across your feed.',
      category: 'Creator',
      metricLabel: 'Posts',
      currentValue: m.postsCount,
      tiers: [1, 5, 20, 50],
    }),
    evaluateAchievement({
      id: 'reel_director',
      title: 'Reel Director',
      description: 'Share vertical Reels with the NEXORA community.',
      category: 'Creator',
      metricLabel: 'Reels',
      currentValue: m.reelsCount,
      tiers: [1, 3, 10, 25],
    }),
    evaluateAchievement({
      id: 'story_spark',
      title: 'Moment Keeper',
      description: 'Post 24-hour Stories and Highlights.',
      category: 'Creator',
      metricLabel: 'Stories',
      currentValue: m.storiesCount,
      tiers: [1, 5, 15, 40],
    }),
    evaluateAchievement({
      id: 'social_circle',
      title: 'Circle Builder',
      description: 'Connect with real friends on NEXORA.',
      category: 'Social',
      metricLabel: 'Friends',
      currentValue: m.friendsCount,
      tiers: [1, 5, 20, 50],
    }),
    evaluateAchievement({
      id: 'crowd_favorite',
      title: 'Crowd Favorite',
      description: 'Earn likes on your shared posts and reels.',
      category: 'Creator',
      metricLabel: 'Likes',
      currentValue: m.totalLikes,
      tiers: [5, 25, 100, 500],
    }),
    evaluateAchievement({
      id: 'conversation_catalyst',
      title: 'Conversation Catalyst',
      description: 'Spark real discussions through comments.',
      category: 'Social',
      metricLabel: 'Comments',
      currentValue: m.totalComments,
      tiers: [2, 15, 50, 150],
    }),
    evaluateAchievement({
      id: 'bookmark_worthy',
      title: 'Worth Saving',
      description: 'Create posts that members bookmark.',
      category: 'Creator',
      metricLabel: 'Saves',
      currentValue: m.totalSaves,
      tiers: [1, 10, 30, 100],
    }),
    evaluateAchievement({
      id: 'community_pillar',
      title: 'Community Pillar',
      description: 'Join or host active NEXORA communities.',
      category: 'Community',
      metricLabel: 'Groups',
      currentValue: m.communitiesCount,
      tiers: [1, 3, 6, 12],
    }),
    evaluateAchievement({
      id: 'life_chronicler',
      title: 'Life Chronicler',
      description: 'Record personal milestones on your Life Timeline.',
      category: 'Consistency',
      metricLabel: 'Milestones',
      currentValue: m.milestonesCount,
      tiers: [1, 3, 7, 15],
    }),
    evaluateAchievement({
      id: 'security_guardian',
      title: 'Security Guardian',
      description: 'Protect your account with Two-Factor Authentication.',
      category: 'Security',
      metricLabel: '2FA Active',
      currentValue: m.twoFactorEnabled ? 4 : 0,
      tiers: [1, 2, 3, 4],
    }),
  ];

  const activityXp =
    m.postsCount * 15 +
    m.reelsCount * 20 +
    m.storiesCount * 8 +
    m.notesCount * 5 +
    m.friendsCount * 10 +
    m.totalLikes * 2 +
    m.totalComments * 4 +
    Math.min(200, m.accountDays * 3);

  const badgeXp = items.reduce((sum, i) => sum + i.xpEarned, 0);
  const totalXp = badgeXp + activityXp;

  const xpPerLevel = 250;
  const level = Math.max(1, Math.floor(totalXp / xpPerLevel) + 1);
  const currentLevelFloor = (level - 1) * xpPerLevel;
  const nextLevelXp = level * xpPerLevel;
  const levelProgressPct = Math.min(
    100,
    Math.max(0, Math.round(((totalXp - currentLevelFloor) / xpPerLevel) * 100))
  );

  return {
    totalXp,
    level,
    levelTitle: getLevelTitle(level),
    nextLevelXp,
    levelProgressPct,
    unlockedCount: items.filter((i) => i.tier !== 'Locked').length,
    platinumCount: items.filter((i) => i.tier === 'Platinum').length,
    items,
  };
}
