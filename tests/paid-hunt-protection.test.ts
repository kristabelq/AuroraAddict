import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { DELETE, PATCH } from '@/app/api/hunts/[id]/route';
import { POST as confirmPayment } from '@/app/api/hunts/[id]/payment/confirm/route';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/supabase/storage', () => ({ uploadImage: jest.fn() }));

describe('Hunts with confirmed payments', () => {
  let ownerId: string;
  let payerId: string;
  let huntId: string;
  const ctx = () => ({ params: Promise.resolve({ id: huntId }) });
  const edit = (isPaid: boolean) => {
    const body = new FormData();
    const fields = { name: 'Renamed', description: '', location: 'Test', timezone: 'UTC', isPublic: 'true', isPaid: String(isPaid) };
    Object.entries(fields).forEach(([k, v]) => body.set(k, v));
    return PATCH(new Request('http://test', { method: 'PATCH', body }), ctx());
  };
  const remove = () => DELETE(new Request('http://test', { method: 'DELETE' }), ctx());
  const confirm = () =>
    confirmPayment(new Request('http://test', { method: 'POST', body: JSON.stringify({ userId: payerId }) }), ctx());

  beforeEach(async () => {
    const [owner, payer] = await Promise.all(
      ['paid-owner@test.com', 'paid-payer@test.com'].map((email) => prisma.user.create({ data: { email } }))
    );
    ownerId = owner.id;
    payerId = payer.id;
    const hunt = await prisma.hunt.create({
      data: {
        name: 'Paid hunt', userId: ownerId, isPaid: true, price: 100,
        startDate: new Date(Date.now() + 864e5), endDate: new Date(Date.now() + 2 * 864e5),
        participants: {
          create: [
            { userId: ownerId, status: 'confirmed' },
            { userId: payerId, status: 'pending', paymentStatus: 'marked_paid' },
          ],
        },
      },
    });
    huntId = hunt.id;
    (getServerSession as jest.Mock).mockResolvedValue({ user: { id: ownerId } });
  });

  afterEach(() => prisma.user.deleteMany({ where: { id: { in: [ownerId, payerId] } } }));
  afterAll(() => prisma.$disconnect());

  it('cannot be deleted or made free after the organizer confirms a payment', async () => {
    expect((await confirm()).status).toBe(200);
    expect((await remove()).status).toBe(400);
    expect((await edit(false)).status).toBe(400);
    expect(await prisma.hunt.findUnique({ where: { id: huntId } })).toMatchObject({ isPaid: true });
  });

  it('can still be edited without changing the paid setting', async () => {
    await confirm();
    expect((await edit(true)).status).toBe(200);
  });

  it('protects payments confirmed before paidAt was recorded', async () => {
    await prisma.huntParticipant.updateMany({
      where: { huntId, userId: payerId },
      data: { status: 'confirmed', paymentStatus: 'confirmed', paidAt: null },
    });
    expect((await remove()).status).toBe(400);
  });

  it('can be deleted when only the organizer is confirmed', async () => {
    await prisma.huntParticipant.deleteMany({ where: { huntId, userId: payerId } });
    expect((await remove()).status).toBe(200);
  });
});
