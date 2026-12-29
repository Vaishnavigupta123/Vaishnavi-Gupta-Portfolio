/**
 * Build Log — the public engineering journal.
 *
 * ADDING A NEW BUILD
 * ------------------
 * Drop one object into `builds` below. Nothing else needs to change: the
 * timeline, the filter bar, the counts and the detail view are all derived
 * from this array.
 *
 * HONESTY RULE
 * ------------
 * `status` is the contract with the reader. Only use 'completed' for work that
 * actually exists and can be opened. Use 'in-progress' while it is being built,
 * 'exploring' while it is only being studied, and 'planned' for anything not
 * started — planned items live in `comingUp`, not in `builds`.
 *
 * Leave `githubUrl` / `demoUrl` / `linkedinUrl` as null until the link is real;
 * the UI hides the button rather than showing a dead one.
 *
 * The long-form `detail` prose is a scaffold — rewrite each one in your own
 * words as you finish the build, so the write-up matches what you actually hit.
 */

/** Status vocabulary. Four states cover every build. */
export const buildStatuses = {
  completed: { label: 'Completed', symbol: '●', tone: 'done' },
  'in-progress': { label: 'In Progress', symbol: '●', tone: 'active' },
  exploring: { label: 'Exploring', symbol: '○', tone: 'study' },
  planned: { label: 'Planned', symbol: '→', tone: 'future' },
}

/**
 * Preferred order for the filter bar. Tags not listed here still appear,
 * they just sort to the end — so a new tag needs no code change.
 */
export const buildFilterOrder = [
  'Backend',
  'Frontend',
  'System Design',
  'Redis',
  'Distributed Systems',
  'Data Structures',
  'AWS',
  'Experiments',
]

export const builds = [
  {
    id: 3,
    slug: 'kafka-order-pipeline',
    title: 'Kafka Order Pipeline',
    date: '2026-09-22',
    category: 'Distributed Systems',
    tags: ['Backend', 'Distributed Systems', 'System Design'],
    status: 'in-progress',
    featured: true,
    description:
      'Building an event-driven order processing pipeline to understand Kafka producers, consumers, topics and consumer groups — and what actually happens when a consumer dies mid-batch.',
    technologies: ['Node.js', 'Kafka', 'PostgreSQL'],
    learned: ['Event-driven architecture', 'Consumer groups', 'Partitions', 'Offset commits'],
    githubUrl: null,
    demoUrl: null,
    linkedinUrl: null,
    detail: {
      why: 'Every backend tutorial stops at "call the payment service from the order handler". That works until the payment service is slow, and then checkout is slow too. I wanted to feel the difference between calling a service and publishing an event, rather than just reading about it.',
      problem:
        'An order touches payment, inventory and notifications. Doing all three inside the HTTP request couples them together: one slow dependency stalls the response, one failure rolls back work that already succeeded, and adding a fourth step means editing the checkout handler again. The pipeline needs to accept the order fast and let the rest happen independently.',
      flow: [
        'Client · POST /orders',
        'Order API — validate + persist',
        'Kafka topic · orders.created',
        'Consumer group · order-workers',
        'Payment · Inventory · Notifications',
      ],
      implemented: [
        'A producer that writes to orders.created keyed by orderId, so every event for one order lands on the same partition and stays in order.',
        'Three consumers in a single consumer group, so Kafka hands each partition to exactly one worker and rebalances when one drops out.',
        'Manual offset commits after the work succeeds — committing before processing is how you silently lose orders.',
        'An order_events table in PostgreSQL recording each state transition, so the status of an order is a projection rather than a guess.',
      ],
      learned: [
        'Partitions are the unit of parallelism — a consumer group cannot usefully have more active consumers than partitions.',
        'Ordering is per partition, not per topic; the message key is what buys you ordering where it matters.',
        'At-least-once delivery is the default, which makes idempotent consumers a requirement rather than a nicety.',
        'A rebalance pauses consumption — slow processing inside a single poll gets the worker kicked out of the group.',
      ],
      challenges: [
        'The first version committed offsets automatically. Killing a worker mid-batch dropped the in-flight messages entirely; switching to manual commits after processing fixed it.',
        'Duplicate orders appeared after a rebalance. A unique constraint on the event id turned those retries into harmless no-ops.',
      ],
      improvements: [
        'A dead letter topic for events that fail repeatedly, instead of retrying them forever.',
        'A schema registry so producers and consumers cannot drift apart on the payload shape.',
        'Consumer lag monitoring — right now nothing tells me when a worker is falling behind.',
      ],
      architecture: [
        'POST /orders',
        '    │',
        '    ▼',
        ' Order API ──► validate ──► PostgreSQL (orders)',
        '    │',
        '    ▼  produce · key = orderId',
        ' topic: orders.created',
        '    │',
        '    ├── partition 0 ──┐',
        '    ├── partition 1 ──┤',
        '    └── partition 2 ──┤',
        '                      ▼',
        '       consumer group: order-workers',
        '          ├─ payment-worker',
        '          ├─ inventory-worker',
        '          └─ notification-worker',
        '                      │',
        '                      ▼',
        '            PostgreSQL (order_events)',
      ],
    },
  },
  {
    id: 2,
    slug: 'bloom-filter-username-check',
    title: 'Bloom Filter',
    date: '2026-09-18',
    category: 'Data Structures',
    tags: ['Backend', 'Data Structures', 'Redis'],
    status: 'completed',
    featured: false,
    description:
      'Built a username availability checker on top of a Bloom filter to understand probabilistic data structures — and why being wrong in only one direction is a useful property.',
    technologies: ['Node.js', 'Redis', 'JavaScript'],
    learned: ['Hash functions', 'False positives', 'Memory efficiency', 'Bit arrays'],
    githubUrl: null,
    demoUrl: null,
    linkedinUrl: null,
    detail: {
      why: 'Signup forms check username availability on every keystroke. That is a database query per character, for a question that is almost always answered "yes, it is free". I wanted a structure that could answer the common case without touching the database at all.',
      problem:
        'A membership check against millions of usernames is cheap in a database but not free, and the traffic pattern is hostile — fast, repetitive and mostly negative lookups. Keeping every username in memory to avoid the query costs more memory than it saves.',
      flow: [
        'Client · types a username',
        'API Server',
        'Bloom filter check',
        'Redis bitmap',
        'Definitely free · or · maybe taken → confirm in DB',
      ],
      implemented: [
        'A fixed-size bit array in Redis, addressed with SETBIT and GETBIT, so the filter lives outside the Node process and survives a restart.',
        'Three independent hash positions derived from one 64-bit hash, rather than running three separate hash functions.',
        'An early return: if any bit is 0 the username is definitely free, and no database query happens at all.',
        'A database confirmation on the "maybe taken" path, since a positive answer from the filter can be wrong.',
      ],
      learned: [
        'A Bloom filter has one-sided error: false positives are possible, false negatives are not. The whole design rests on that asymmetry.',
        'The false positive rate is a function of bit array size, item count and hash count — a dial you set, not an accident.',
        'Storing membership as bits rather than strings cut memory by orders of magnitude for the same number of entries.',
        'You cannot delete from a standard Bloom filter; clearing a bit would break every other entry sharing it.',
      ],
      challenges: [
        'My first version called three unrelated hash libraries and was slower than the database query it replaced. Deriving k positions from one base hash made it fast enough to be worth having.',
        'Sizing the filter was guesswork until I worked through the math and picked the bit count from a target error rate instead of a round number.',
      ],
      improvements: [
        'A counting Bloom filter, or a scalable variant, so released usernames can actually be removed.',
        'Rebuild the filter from the database on a schedule, so a lost Redis key cannot quietly make every username look free.',
        'Expose the observed false positive rate as a metric to confirm the sizing held up in practice.',
      ],
      architecture: [
        '"vaishnavi"',
        '     │',
        '     ├─ h1 ─► bit 14 ─┐',
        '     ├─ h2 ─► bit 77 ─┤',
        '     └─ h3 ─► bit 14 ─┤  (collision = false positive)',
        '                      ▼',
        '       Redis bitmap: users:bloom',
        '         SETBIT / GETBIT',
        '                      │',
        '       ┌──────────────┴──────────────┐',
        '       ▼                             ▼',
        '  any bit = 0                  all bits = 1',
        '  definitely free              maybe taken',
        '  no DB query                        │',
        '                                     ▼',
        '                            PostgreSQL confirm',
      ],
    },
  },
  {
    id: 1,
    slug: 'redis-rate-limiter',
    title: 'Redis Rate Limiter',
    date: '2026-09-12',
    category: 'Backend / Redis',
    tags: ['Backend', 'Redis', 'System Design'],
    status: 'completed',
    featured: true,
    description:
      'Built a Redis-based API rate limiter to understand how sliding-window rate limiting, TTL and request throttling work in a real application rather than in a diagram.',
    technologies: ['Node.js', 'Express', 'Redis'],
    learned: ['Sliding window', 'TTL', 'Atomic operations', '429 responses'],
    githubUrl: null,
    demoUrl: null,
    linkedinUrl: null,
    detail: {
      why: 'Every API I had worked with had rate limiting somewhere in the stack, and I had never written one. I wanted to understand why the naive counter everyone starts with is wrong, and what a real implementation does instead.',
      problem:
        'A fixed-window counter resets on a clock boundary, so a client can send a full quota at the end of one window and another full quota at the start of the next — double the intended rate in a fraction of a second. A sliding window judges each request against the trailing window instead of a shared boundary, which removes the burst.',
      flow: [
        'Client',
        'API Server',
        'Rate Limiter middleware',
        'Redis · sorted set per key',
        'Allowed · 200 · or · Blocked · 429',
      ],
      implemented: [
        'One Redis sorted set per client key, with the request timestamp as both the member and the score.',
        'A four-command sequence per request: drop entries older than the window, count what remains, record the new hit, refresh the key TTL.',
        'The whole sequence in a MULTI pipeline, so two concurrent requests cannot both read a stale count and both get through.',
        'Standard headers on every response — X-RateLimit-Remaining, X-RateLimit-Reset, and Retry-After on a rejection — so clients can back off instead of hammering.',
      ],
      learned: [
        'A fixed window allows up to twice the limit across its boundary; a sliding window is the fix, and it costs one sorted set per key.',
        'Read-then-write across two round trips is a race. Atomicity is the entire correctness argument for a limiter.',
        'TTL is not just cleanup — without it, every key that ever saw a single request stays in memory forever.',
        '429 is only useful if it carries Retry-After; without it, clients retry immediately and make the problem worse.',
      ],
      challenges: [
        'The first version used INCR with an EXPIRE, which let bursts through at the window boundary. Moving to a sorted set of timestamps made the window genuinely sliding.',
        'Under concurrent load the count occasionally went over the limit, because the read and the write were separate round trips. Wrapping them in one pipeline closed the gap.',
        'Keys stopped expiring — EXPIRE was only set on creation, so a continuously used key kept its original TTL and eventually became immortal.',
      ],
      improvements: [
        'Move the sequence into a Lua script so it is one atomic operation server-side rather than a pipeline.',
        'Per-route and per-plan limits instead of a single global number.',
        'A token bucket variant for endpoints where a short, controlled burst is acceptable.',
        'Fail-open behaviour when Redis is unreachable, so the limiter cannot take the whole API down with it.',
      ],
      architecture: [
        'Client',
        '  │  GET /api/resource',
        '  ▼',
        'Express middleware',
        '  │',
        '  ▼',
        'Rate limiter · key = rl:{userId}',
        '  │',
        '  │  MULTI',
        '  │    ZREMRANGEBYSCORE   drop hits older than window',
        '  │    ZCARD              count the window',
        '  │    ZADD               record this hit',
        '  │    EXPIRE             refresh TTL',
        '  │  EXEC',
        '  ▼',
        'Redis sorted set',
        '  │',
        '  ├────────────► count < limit',
        '  │              200 OK',
        '  │              X-RateLimit-Remaining: n',
        '  │',
        '  └────────────► count >= limit',
        '                 429 Too Many Requests',
        '                 Retry-After: <seconds>',
      ],
    },
  },
]

/** Concepts being studied right now — not builds, and deliberately not dated. */
export const currentlyExploring = [
  { topic: 'Redis internals', note: 'persistence, eviction, pipelining' },
  { topic: 'Distributed systems', note: 'consistency, partitions, consensus' },
  { topic: 'AWS', note: 'ECS, SQS, CloudWatch' },
  { topic: 'Kafka', note: 'offsets, rebalancing, delivery guarantees' },
  { topic: 'System design', note: 'caching layers, queues, read paths' },
  { topic: 'Performance optimization', note: 'profiling, N+1 queries, indexes' },
]

/** Queued, not started. Rendered in a deliberately muted, separate block. */
export const comingUp = [
  { id: 1, title: 'Distributed Lock with Redis', note: 'Redlock, lease expiry, fencing tokens' },
  { id: 2, title: 'Notification System', note: 'fan-out, retries, delivery guarantees' },
  { id: 3, title: 'Kafka-based Order Processing', note: 'dead letter topics, replay' },
  { id: 4, title: 'AWS Deployment', note: 'containers, CI/CD, observability' },
]

/* ------------------------------------------------------------------ */
/* Date helpers. Dates are stored as plain ISO strings (YYYY-MM-DD)    */
/* and parsed as local time, so the displayed day never shifts by      */
/* a timezone offset.                                                   */
/* ------------------------------------------------------------------ */

function toDate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Sep 22" — the timeline rail marker. */
export function formatDayMonth(iso) {
  return toDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "September 2026" — the card meta line. */
export function formatMonthYear(iso) {
  return toDate(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

/** "September 22, 2026" — the detail view. */
export function formatLongDate(iso) {
  return toDate(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function getYear(iso) {
  return iso.slice(0, 4)
}

/** Zero-padded build number: 1 -> "01". */
export function buildNumber(id) {
  return String(id).padStart(2, '0')
}
