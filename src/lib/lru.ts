// Cache mémoire borné : au-delà de `capacity` entrées, la moins récemment lue ou écrite sort.

export type Lru<K, V> = {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
};

export function createLru<K, V>(capacity: number): Lru<K, V> {
  // L'ordre d'insertion d'une `Map` sert d'ordre d'usage : une entrée lue est remise à la fin.
  const entries = new Map<K, V>();
  return {
    get(key) {
      if (!entries.has(key)) return undefined;
      const value = entries.get(key) as V;
      entries.delete(key);
      entries.set(key, value);
      return value;
    },
    set(key, value) {
      entries.delete(key);
      entries.set(key, value);
      if (entries.size > capacity) entries.delete(entries.keys().next().value as K);
    },
  };
}
