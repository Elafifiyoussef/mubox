/** The sentence of an error answer. FastAPI sends a list of messages for refused fields (422). */
export const errorDetail = (body: unknown, fallback: string): string => {
    const detail = (body as null | { detail?: unknown })?.detail;
    if (typeof detail === 'string') return detail;
    if (!Array.isArray(detail)) return fallback;
    return (
        detail
            .map((item) => item?.msg)
            .filter(Boolean)
            .join('. ') || fallback
    );
};
