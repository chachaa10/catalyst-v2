export interface UploadedFormFile {
	bytes: Uint8Array;
	contentType: string;
	fileName: string;
	sizeBytes: number;
}

export const readFormFile = async (
	formData: FormData,
	field: string
): Promise<
	| { file: UploadedFormFile; ok: true }
	| { message: string; ok: false }
> => {
	const value = formData.get(field);

	if (!(value instanceof File)) {
		return { message: "Choose a file to upload.", ok: false };
	}

	if (value.size === 0) {
		return { message: "The file is empty. Choose a file to upload.", ok: false };
	}

	const bytes = new Uint8Array(await value.arrayBuffer());

	return {
		file: {
			bytes,
			contentType: value.type || "application/octet-stream",
			fileName: value.name,
			sizeBytes: value.size
		},
		ok: true
	};
};
