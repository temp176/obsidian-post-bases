export interface PostImage {
	offset?: number;
	markup?: string;
	src: string;
	name: string;
}

export interface Post {
	notePath: string;
	noteLabel: string;
	displayName: string;
	username?: string;
	published?: string;
	body?: string;
	tags: string[];
	status?: string;
	favorite?: boolean;
	sourceUrl?: string;
	avatar?: string;
	externalAvatar?: URL;
	attachments: PostImage[];
	useNoteBody: boolean;
	useBodyImages: boolean;
}
