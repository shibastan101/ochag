export interface User {
  id: string;
  name: string;
  email: string;
  color: string;
}

export interface Member extends User {
  role: 'owner' | 'member';
  joinedAt: string;
}

export interface Project {
  id: string;
  name: string;
  targetAmount: number;
  createdAt: string;
  inviteCode: string;
  role: 'owner' | 'member';
}

export interface ProjectSummary extends Project {
  saved: number;
  members: Member[];
}

export interface Contribution {
  id: string;
  projectId: string;
  userId: string;
  amount: number;
  date: string;
  comment: string;
  createdAt: string;
}

export type Priority = 1 | 2 | 3;

export interface Characteristic {
  name: string;
  value: string;
}

export interface Product {
  id: string;
  projectId: string;
  addedBy: string;
  title: string;
  url: string;
  imageUrl: string;
  price: number;
  originalPrice: number | null;
  unitPrice: number | null;
  quantity: number;
  priority: Priority;
  pinned: boolean;
  purchased: boolean;
  purchasedAt: string | null;
  description: string;
  characteristics: Characteristic[];
  gallery: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MeResponse {
  user: User;
  projects: ProjectSummary[];
}

export type TripItemType = 'ticket' | 'hotel' | 'document' | 'note' | 'link';

export interface TripItem {
  id: string;
  tripId: string;
  projectId: string;
  type: TripItemType;
  title: string;
  url: string;
  imageUrl: string;
  description: string;
  date: string;
  endDate: string;
  time: string;
  price: number;
  address: string;
  confirmation: string;
  pinned: boolean;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Trip {
  id: string;
  projectId: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  budget: number;
  notes: string;
  coverImage: string;
  pinned: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  items: TripItem[];
}

export interface WorkspaceData {
  project: Project;
  members: Member[];
  contributions: Contribution[];
  products: Product[];
  trips: Trip[];
}

export interface InviteInfo {
  projectName: string;
  ownerName: string;
  memberCount: number;
  alreadyMember: boolean;
}

export interface ProductInput {
  title: string;
  url: string;
  imageUrl: string;
  price: number;
  originalPrice: number | null;
  unitPrice: number | null;
  quantity: number;
  priority: Priority;
  pinned: boolean;
  description: string;
  characteristics: Characteristic[];
  gallery: string[];
  purchased?: boolean;
}

export interface ContributionInput {
  amount: number;
  date: string;
  comment: string;
  userId?: string;
}

export interface TripInput {
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  budget: number;
  notes: string;
  coverImage: string;
  pinned: boolean;
}

export interface TripItemInput {
  type: TripItemType;
  title: string;
  url: string;
  imageUrl: string;
  description: string;
  date: string;
  endDate: string;
  time: string;
  price: number;
  address: string;
  confirmation: string;
  pinned: boolean;
}

export interface MetadataResult {
  title: string;
  imageUrl: string;
  gallery: string[];
  price: number | null;
  originalPrice: number | null;
  unitPrice: number | null;
  currency: string;
  description: string;
  characteristics: Characteristic[];
  siteName: string;
  sourceHost: string;
  provider: 'open-graph' | 'ozon-api' | 'ozon-html';
  partial: boolean;
  warning: string;
  url: string;
}
