import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import Stripe from 'stripe';
import {createRemoteJWKSet, jwtVerify} from 'jose';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseConfig();
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

interface PlanDefinition {
  id: 'starter' | 'growth' | 'pro';
  name: string;
  priceMonthly: number;
  unitAmountCents: number;
  tagline: string;
  staffLimit: number | null;
  jobLimit: number | null;
  multiLocation: boolean;
}

const PLANS: Record<'starter' | 'growth' | 'pro', PlanDefinition> = {
  starter: {
    id: 'starter',
    name: 'Starter Spot',
    priceMonthly: 19,
    unitAmountCents: 1900,
    tagline: 'Essential live QR storefront for single-location shops',
    staffLimit: 0,
    jobLimit: 0,
    multiLocation: false,
  },
  growth: {
    id: 'growth',
    name: 'Growth Spot',
    priceMonthly: 49,
    unitAmountCents: 4900,
    tagline: 'Full team roster, kudos & tips, and local hiring inbox',
    staffLimit: 15,
    jobLimit: 3,
    multiLocation: false,
  },
  pro: {
    id: 'pro',
    name: 'Multi-Spot Pro',
    priceMonthly: 99,
    unitAmountCents: 9900,
    tagline: 'Unlimited staff, unlimited jobs, and multi-location management',
    staffLimit: null,
    jobLimit: null,
    multiLocation: true,
  },
};

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearer(req: Request): Promise<VerifiedAuthUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  try {
    const {payload} = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      audience: firebaseConfig.projectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = payload.email_verified === true;
    if (!uid) return null;
    return {uid, email, emailVerified};
  } catch {
    return null;
  }
}

function resolveAppBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\/.+/.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = typeof protoHeader === 'string' && protoHeader.split(',')[0].trim() === 'https' ? 'https' : 'http';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : `localhost:${PORT}`;
  return `${proto}://${host}`;
}

// Stripe webhook needs raw body before express.json()
app.post('/api/stripe-webhook', express.raw({type: 'application/json'}), (req: Request, res: Response) => {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !webhookSecret) {
    res.status(200).json({received: true});
    return;
  }

  const signature = req.headers['stripe-signature'];
  if (typeof signature !== 'string') {
    res.status(400).json({error: 'Missing Stripe signature header'});
    return;
  }

  try {
    const event = stripe.webhooks.constructEvent(req.body as Buffer, signature, webhookSecret);
    if (event.type === 'checkout.session.completed' || event.type === 'customer.subscription.updated') {
      // Subscription confirmation is verified synchronously on /api/checkout/verify-session
      // and synced to Firestore under the authenticated owner context.
    }
    res.status(200).json({received: true});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook verification failed';
    res.status(400).json({error: message});
  }
});

app.use(express.json({limit: '1mb'}));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({status: 'ok'});
});

app.get('/api/billing/status', (_req: Request, res: Response) => {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  res.json({
    stripeConfigured,
    plans: Object.values(PLANS),
  });
});

app.post('/api/checkout/create-session', async (req: Request, res: Response) => {
  const authUser = await verifyFirebaseBearer(req);
  if (!authUser) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (!authUser.emailVerified) {
    res.status(403).json({error: 'Please verify your email address before subscribing.'});
    return;
  }

  const body = req.body as {tier?: unknown; consentId?: unknown};
  const tier = typeof body.tier === 'string' ? body.tier : '';
  const consentId = typeof body.consentId === 'string' ? body.consentId.trim() : '';

  if (tier !== 'starter' && tier !== 'growth' && tier !== 'pro') {
    res.status(400).json({error: 'Invalid subscription tier selected.'});
    return;
  }
  if (!consentId || !/^[a-zA-Z0-9_-]{1,128}$/.test(consentId)) {
    res.status(400).json({error: 'Signed business setup consent is required before checkout.'});
    return;
  }

  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({
      code: 'STRIPE_NOT_CONFIGURED',
      error: 'Live Stripe Checkout requires STRIPE_SECRET_KEY in environment secrets.',
    });
    return;
  }

  const plan = PLANS[tier];
  const baseUrl = resolveAppBaseUrl(req);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: authUser.email || undefined,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Qspot ${plan.name}`,
              description: plan.tagline,
            },
            unit_amount: plan.unitAmountCents,
            recurring: {
              interval: 'month',
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        uid: authUser.uid,
        tier: plan.id,
        consentId,
      },
      subscription_data: {
        metadata: {
          uid: authUser.uid,
          tier: plan.id,
          consentId,
        },
      },
      success_url: `${baseUrl}/claim?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/claim?checkout=canceled`,
    });

    res.json({
      url: session.url,
      sessionId: session.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start Stripe Checkout.';
    res.status(500).json({error: message});
  }
});

app.post('/api/checkout/verify-session', async (req: Request, res: Response) => {
  const authUser = await verifyFirebaseBearer(req);
  if (!authUser) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }

  const body = req.body as {sessionId?: unknown};
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!sessionId || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
    res.status(400).json({error: 'Invalid Stripe Checkout session ID.'});
    return;
  }

  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({error: 'Stripe is not configured on the server.'});
    return;
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.uid !== authUser.uid) {
      res.status(403).json({error: 'Session does not belong to the signed-in owner.'});
      return;
    }

    const isPaid = session.payment_status === 'paid' || session.status === 'complete';
    if (!isPaid) {
      res.status(400).json({error: 'Checkout session has not completed payment.'});
      return;
    }

    const tierRaw = session.metadata?.tier;
    const tier = tierRaw === 'starter' || tierRaw === 'growth' || tierRaw === 'pro' ? tierRaw : 'growth';
    const customerId = typeof session.customer === 'string' ? session.customer : '';
    const subscriptionId = typeof session.subscription === 'string' ? session.subscription : '';

    res.json({
      verified: true,
      tier,
      subscriptionStatus: 'active',
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscriptionId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to verify Stripe session.';
    res.status(500).json({error: message});
  }
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(500).json({error: 'Internal server error'});
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Qspot server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
