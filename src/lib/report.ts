/** Rapporte une erreur d'une opération lancée sans attente (`promise.catch(report('contexte'))`). */
export const report = (what: string) => (error: unknown) => console.error(what, error);
