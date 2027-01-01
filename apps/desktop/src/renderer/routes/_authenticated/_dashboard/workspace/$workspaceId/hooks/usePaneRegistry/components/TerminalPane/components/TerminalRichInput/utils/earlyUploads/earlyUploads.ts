import type { PromptInputFile } from "@superset/ui/ai-elements/prompt-input";

export interface UploadHost {
	/** Gives the path of the new copy in the worktree. */
	upload: (file: PromptInputFile) => Promise<string>;
	/** Null when no file is there. */
	revisionOf: (path: string) => Promise<string | null>;
	/** Removes the file only while it still has this revision. */
	remove: (path: string, revision: string) => Promise<unknown>;
}

interface Upload {
	path: Promise<string>;
	/** Null when it failed. Its revision is null when the host didn't say it. */
	copy: Promise<{ path: string; revision: string | null } | null>;
	/** A prompt may name it, also when its send failed. */
	isNamed: boolean;
}

/**
 * Fleet: the files of one message box, uploaded when they are attached. It
 * lives with the draft, so a file uploads once however often the box is drawn.
 */
export class EarlyUploads {
	private uploads = new Map<string, Upload>();
	private sending = new Map<string, number>();

	/** Starts what is new in the box, and removes the copies of what left it unsent. */
	sync(files: readonly PromptInputFile[], host: UploadHost) {
		const attached = new Set(files.map(({ id }) => id));
		for (const [id, upload] of this.uploads) {
			if (attached.has(id) || this.sending.has(id)) continue;
			this.uploads.delete(id);
			if (!upload.isNamed) void removeCopy(upload, host);
		}
		for (const file of files) {
			if (file.id && !this.uploads.has(file.id)) this.begin(file, host);
		}
	}

	/** Keeps a message's uploads while it is out of the box, since a failed send puts it back. */
	async whileSending(
		files: readonly PromptInputFile[],
		send: () => Promise<void>,
	): Promise<void> {
		const ids = files.flatMap(({ id }) => id ?? []);
		for (const id of ids) this.sending.set(id, (this.sending.get(id) ?? 0) + 1);
		try {
			await send();
			for (const id of ids) this.uploads.delete(id);
		} finally {
			for (const id of ids) {
				const others = (this.sending.get(id) ?? 1) - 1;
				if (others > 0) this.sending.set(id, others);
				else this.sending.delete(id);
			}
		}
	}

	/** The paths a prompt can name, once every file is there. What failed or is gone uploads again. */
	async paths(
		files: readonly PromptInputFile[],
		host: UploadHost,
	): Promise<string[]> {
		const ready = await Promise.all(
			files.map((file) => this.ready(file, host)),
		);
		for (const { upload } of ready) upload.isNamed = true;
		return ready.map(({ path }) => path);
	}

	private async ready(file: PromptInputFile, host: UploadHost) {
		const early = file.id ? this.uploads.get(file.id) : undefined;
		const copy = await early?.copy;
		if (early && copy) {
			const { path, revision } = copy;
			// A host that can't say whether the copy changed is no reason to upload it twice.
			const isThere = await host.revisionOf(path).then(
				(now) => now !== null && (revision === null || now === revision),
				() => true,
			);
			if (isThere) return { upload: early, path };
		}
		const upload = this.begin(file, host);
		return { upload, path: await upload.path };
	}

	private begin(file: PromptInputFile, host: UploadHost): Upload {
		const path = host.upload(file);
		const upload: Upload = {
			path,
			copy: path.then(
				async (path) => ({
					path,
					revision: await host.revisionOf(path).catch(() => null),
				}),
				() => null,
			),
			isNamed: false,
		};
		if (file.id) this.uploads.set(file.id, upload);
		return upload;
	}
}

async function removeCopy({ copy }: Upload, host: UploadHost) {
	const written = await copy;
	if (written?.revision)
		await host.remove(written.path, written.revision).catch(() => {});
}
