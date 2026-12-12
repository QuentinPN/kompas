/** État d'un chargement de données affiché par un outil. */
export type Loadable<T> = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: T };
