export interface PostImage {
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
	sourceUrl?: string;
	avatar?: string;
	attachments: PostImage[];
}
