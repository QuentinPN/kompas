export type View = 'guides' | 'tools' | 'almanax' | 'hunt' | 'settings' | 'reader';

export const router = $state<{ view: View }>({ view: 'guides' });

export function navigate(view: View): void {
  router.view = view;
}
