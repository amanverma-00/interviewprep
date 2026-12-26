import { createPolar, webhooks, type Environment, type Polar } from '@polar-sh/sdk/2026-10';
import type { models } from '@polar-sh/sdk/2026-10';

export interface PolarCheckoutOptions {
    amount: number; // Major currency unit (e.g., INR or USD; converted to minor units internally)
    currency?: string;
    bookingId: string;
    mentorId: string;
    studentId: string;
    duration: 30 | 60;
    customerEmail?: string;
    customerName?: string;
    successUrl: string;
    returnUrl?: string;
    metadata?: Record<string, string | number | boolean>;
}

export interface PolarCheckoutResult {
    id: string;
    url: string;
    status: models.CheckoutStatus;
    amount: number;
    currency: string;
    expiresAt: string;
}

export interface PolarRefundResult {
    id: string;
    status: models.RefundStatus;
    amount: number;
    currency: string;
    orderId: string;
}

class PolarService {
    private client: Polar | null = null;
    private warnedMissingConfig = false;

    private getEnvironment(): Environment {
        const env = (process.env.POLAR_ENVIRONMENT || 'sandbox').toLowerCase();
        return env === 'production' ? 'production' : 'sandbox';
    }

    private getAccessToken(): string | undefined {
        const token = process.env.POLAR_ACCESS_TOKEN?.trim();
        if (!token || token.includes('your_polar_')) {
            return undefined;
        }
        return token;
    }

    private getMentorProductId(): string | undefined {
        const productId = process.env.POLAR_MENTOR_PRODUCT_ID?.trim();
        if (!productId || productId.includes('your_polar_')) {
            return undefined;
        }
        return productId;
    }

    private getWebhookSecret(): string | undefined {
        const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
        if (!secret || secret.includes('your_polar_') || secret.includes('your_webhook_')) {
            return undefined;
        }
        return secret;
    }

    isConfigured(): boolean {
        return Boolean(this.getAccessToken() && this.getMentorProductId());
    }

    private getClient(): Polar {
        const accessToken = this.getAccessToken();
        if (!accessToken) {
            if (!this.warnedMissingConfig) {
                console.warn('[PolarService] POLAR_ACCESS_TOKEN is not set. Payment features are unavailable.');
                this.warnedMissingConfig = true;
            }
            throw new Error('Polar payment gateway is not configured (missing POLAR_ACCESS_TOKEN).');
        }

        if (!this.client) {
            this.client = createPolar({
                accessToken,
                environment: this.getEnvironment(),
            });
        }

        return this.client;
    }

    /**
     * Creates a Polar Checkout Session for a mentor booking using an ad-hoc fixed price
     * on the configured mentor session product.
     */
    async createCheckout(options: PolarCheckoutOptions): Promise<PolarCheckoutResult> {
        const polar = this.getClient();
        const productId = this.getMentorProductId();
        if (!productId) {
            throw new Error('Polar payment gateway is not configured (missing POLAR_MENTOR_PRODUCT_ID).');
        }

        const currency = (options.currency || 'INR').toLowerCase() as models.PresentmentCurrency;
        const amountInMinorUnits = Math.round(options.amount * 100);

        const checkout = await polar.checkouts.create({
            products: [productId],
            prices: {
                [productId]: [
                    {
                        amount_type: 'fixed',
                        price_amount: amountInMinorUnits,
                        price_currency: currency,
                    },
                ],
            },
            currency,
            external_customer_id: options.studentId,
            customer_email: options.customerEmail,
            customer_name: options.customerName,
            success_url: options.successUrl,
            return_url: options.returnUrl,
            metadata: {
                bookingId: options.bookingId,
                mentorId: options.mentorId,
                studentId: options.studentId,
                duration: options.duration,
                ...(options.metadata || {}),
            },
        });

        return {
            id: checkout.id,
            url: checkout.url,
            status: checkout.status,
            amount: checkout.amount,
            currency: checkout.currency,
            expiresAt: checkout.expires_at,
        };
    }

    /**
     * Retrieves a Polar Checkout Session by ID.
     */
    async getCheckout(checkoutId: string): Promise<models.Checkout> {
        const polar = this.getClient();
        return polar.checkouts.get(checkoutId);
    }

    /**
     * Finds the Polar Order generated from a Checkout Session ID.
     */
    async getOrderByCheckoutId(checkoutId: string): Promise<models.Order | null> {
        const polar = this.getClient();
        const result = await polar.orders.list({
            checkout_id: checkoutId,
            limit: 1,
        });
        return result.items[0] || null;
    }

    /**
     * Issues a full or partial refund for a Polar Order.
     * Amount is in major currency units (converted to minor units internally).
     */
    async refundOrder(
        orderId: string,
        amount: number,
        comment?: string,
        reason: models.Reason = 'customer_request'
    ): Promise<PolarRefundResult> {
        const polar = this.getClient();
        const refund = await polar.refunds.create({
            order_id: orderId,
            amount: Math.round(amount * 100),
            reason,
            comment,
            revoke_benefits: false,
        });

        return {
            id: refund.id,
            status: refund.status,
            amount: refund.amount,
            currency: refund.currency,
            orderId: refund.order_id,
        };
    }

    /**
     * Validates a Polar webhook request signature and parses the typed event payload.
     * Requires the raw request body before JSON parsing.
     */
    async verifyAndParseWebhook(
        rawBody: string | Uint8Array,
        headers: Record<string, string>
    ) {
        const webhookSecret = this.getWebhookSecret();
        if (!webhookSecret) {
            throw new Error('POLAR_WEBHOOK_SECRET is not configured.');
        }

        return webhooks.validateEvent(rawBody, headers, webhookSecret);
    }

    /**
     * Calculates the platform fee and mentor payout for a booking amount.
     * Commission rate from env (default 15%).
     */
    calculateSplit(amount: number): { platformFee: number; mentorPayout: number } {
        const commissionRate = parseFloat(process.env.PLATFORM_COMMISSION_RATE || '0.15');
        const platformFee = Math.round(amount * commissionRate);
        const mentorPayout = amount - platformFee;
        return { platformFee, mentorPayout };
    }
}

const polarService = new PolarService();
export default polarService;
export { PolarService, webhooks };
