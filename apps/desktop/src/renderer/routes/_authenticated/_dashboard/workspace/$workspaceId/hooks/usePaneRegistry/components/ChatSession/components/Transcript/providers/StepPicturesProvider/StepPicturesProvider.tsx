import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type StepPicture, stepPictureKey } from "../../utils/stepPictures";

/** Null when the picture is gone. */
export type ReadStepPicture = (picture: StepPicture) => Promise<Blob | null>;

interface StepPictures {
	queryOf: (picture: StepPicture) => {
		queryKey: readonly unknown[];
		queryFn: () => Promise<Blob | null>;
		staleTime: number;
		retry: boolean;
	};
	prefetch: (pictures: readonly StepPicture[]) => void;
}

/** Null where the steps' pictures can't be read, so their rows don't open. */
const StepPicturesContext = createContext<StepPictures | null>(null);

/** Fleet: reads the pictures the agent looked at, each when its step is opened. */
export function StepPicturesProvider({
	chatId,
	read,
	children,
}: {
	chatId: string;
	read: ReadStepPicture;
	children: ReactNode;
}) {
	const queryClient = useQueryClient();
	const value = useMemo<StepPictures>(() => {
		const queryOf = (picture: StepPicture) => ({
			queryKey: ["step-picture", chatId, stepPictureKey(picture)],
			queryFn: () => read(picture),
			staleTime: Number.POSITIVE_INFINITY,
			retry: false,
		});
		return {
			queryOf,
			prefetch: (pictures) => {
				for (const picture of pictures) {
					void queryClient.prefetchQuery(queryOf(picture));
				}
			},
		};
	}, [chatId, read, queryClient]);
	return <StepPicturesContext value={value}>{children}</StepPicturesContext>;
}

export const useStepPictures = () => useContext(StepPicturesContext);

export function useStepPictureBlob(picture: StepPicture | undefined) {
	const pictures = useStepPictures();
	return useQuery<Blob | null>(
		picture && pictures
			? pictures.queryOf(picture)
			: { queryKey: ["step-picture", null], queryFn: skipToken },
	);
}
