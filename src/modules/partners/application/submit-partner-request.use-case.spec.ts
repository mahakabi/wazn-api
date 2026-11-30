import { type NewPartnerRequest } from '../domain/partner-request';
import { SubmitPartnerRequestUseCase } from './submit-partner-request.use-case';

describe('SubmitPartnerRequestUseCase', () => {
  const saved: NewPartnerRequest[] = [];
  const useCase = new SubmitPartnerRequestUseCase({
    create: (request) => {
      saved.push(request);
      return Promise.resolve('pr1');
    },
  });

  it('normalises the contact details', async () => {
    await expect(
      useCase.execute({
        gymName: ' Pulse ',
        contactName: 'Fahad',
        email: ' Owner@Pulse.SA ',
        phone: '0501234567',
        city: 'Riyadh',
        branchCount: 2,
        message: '  ',
      }),
    ).resolves.toBe('pr1');

    expect(saved[0]).toEqual({
      gymName: 'Pulse',
      contactName: 'Fahad',
      email: 'owner@pulse.sa',
      phone: '+966501234567',
      city: 'Riyadh',
      branchCount: 2,
      message: null,
    });
  });

  it('rejects a non-Saudi mobile', async () => {
    await expect(
      useCase.execute({
        gymName: 'X',
        contactName: 'Y',
        email: 'a@b.sa',
        phone: '12345',
        city: 'Riyadh',
        branchCount: 1,
        message: null,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PHONE' });
  });
});
