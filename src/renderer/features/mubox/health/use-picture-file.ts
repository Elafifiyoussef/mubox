import { useFileDialog } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { toast } from '/@/shared/components/toast/toast';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

/** A link to a picture from the PC, to show it before it is sent. */
export const useFileUrl = (file: File | null) => {
    const [url, setUrl] = useState<null | string>(null);
    useEffect(() => {
        if (!file) return undefined;
        const made = URL.createObjectURL(file);
        setUrl(made);
        return () => {
            URL.revokeObjectURL(made);
            setUrl(null);
        };
    }, [file]);
    return url;
};

/** Picks a picture from the PC; one of another type or too large is refused with a message. */
export const usePictureFile = (onPick: (file: File) => void) => {
    const { t } = useTranslation();
    return useFileDialog({
        accept: TYPES.join(','),
        multiple: false,
        onChange: async (files) => {
            const file = files?.[0];
            if (!file) return;
            if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
                toast.error({ message: t('mubox.cleanup.cover.wrongFile') });
                return;
            }
            // the name and type say picture; only a picture that opens is one
            try {
                (await createImageBitmap(file)).close();
            } catch {
                toast.error({ message: t('mubox.cleanup.cover.wrongFile') });
                return;
            }
            onPick(file);
        },
        resetOnOpen: true,
    });
};
