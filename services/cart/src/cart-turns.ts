// Requests for one cart take turns. A change loads the cart, waits for
// the catalogue, then saves the cart. Two changes that overlap would
// both load the same cart, and the second save would drop the first
// change (lesson 2.6.9 of Automation QA from Zero). With turns, each
// request for a cart starts only when the one before it has answered.
//
// The turns live in this service's memory, so they hold while one copy
// of the cart service runs, as compose runs it. Several copies would
// need the database to take the turns instead.

export type CartTurns = {
  // Runs the work when every earlier request for this cart is done
  take<T>(token: string, work: () => Promise<T>): Promise<T>;
};

export function cartTurns(): CartTurns {
  // The last request waiting for each cart; a cart nobody is changing
  // has no entry
  const lastInLine = new Map<string, Promise<unknown>>();
  return {
    take(token, work) {
      const before = lastInLine.get(token) ?? Promise.resolve();
      const turn = before.then(work);
      // A failed request still ends its turn: the next one goes on
      const done = turn.catch(() => undefined);
      lastInLine.set(token, done);
      void done.then(() => {
        if (lastInLine.get(token) === done) {
          lastInLine.delete(token);
        }
      });
      return turn;
    },
  };
}
