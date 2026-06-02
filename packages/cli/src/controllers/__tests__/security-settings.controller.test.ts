import type { UpdateSecuritySettingsDto } from '@n8n/api-types';
import type { InstanceSettingsLoaderConfig } from '@n8n/config';
import type { AuthenticatedRequest } from '@n8n/db';
import { mock } from 'jest-mock-extended';

import type { EventService } from '@/events/event.service';
import type { InstanceRedactionEnforcementService } from '@/modules/redaction/instance-redaction-enforcement.service';
import { N8N_ENV_FEAT_REDACTION_ENFORCEMENT } from '@/modules/redaction/redaction-enforcement.feature-flag';
import type { SecuritySettingsService } from '@/services/security-settings.service';

import { SecuritySettingsController } from '../security-settings.controller';

describe('SecuritySettingsController', () => {
	const securitySettingsService = mock<SecuritySettingsService>();
	const eventService = mock<EventService>();
	const instanceSettingsLoaderConfig = mock<InstanceSettingsLoaderConfig>({
		securityPolicyManagedByEnv: false,
	});
	const instanceRedactionEnforcementService = mock<InstanceRedactionEnforcementService>();

	const controller = new SecuritySettingsController(
		securitySettingsService,
		eventService,
		instanceSettingsLoaderConfig,
		instanceRedactionEnforcementService,
	);

	const req = mock<AuthenticatedRequest>({
		user: { id: 'user-1', email: 'admin@n8n.io', firstName: 'Admin', lastName: 'User' },
	});

	const flagBefore = process.env[N8N_ENV_FEAT_REDACTION_ENFORCEMENT];

	beforeEach(() => {
		jest.clearAllMocks();
		process.env[N8N_ENV_FEAT_REDACTION_ENFORCEMENT] = 'true';
	});

	afterAll(() => {
		if (flagBefore === undefined) {
			delete process.env[N8N_ENV_FEAT_REDACTION_ENFORCEMENT];
		} else {
			process.env[N8N_ENV_FEAT_REDACTION_ENFORCEMENT] = flagBefore;
		}
	});

	const redactionPolicyEvents = () =>
		eventService.emit.mock.calls.filter(
			([name, payload]) =>
				name === 'instance-policies-updated' &&
				typeof payload === 'object' &&
				payload !== null &&
				'settingName' in payload &&
				String(payload.settingName).startsWith('data_redaction'),
		);

	const dto = (floor: 'off' | 'production' | 'all') =>
		({ redactionEnforcement: { floor } }) as UpdateSecuritySettingsDto;

	describe('updateSecuritySettings — redaction telemetry', () => {
		it('emits the three redaction policy events when the floor changes', async () => {
			instanceRedactionEnforcementService.get.mockResolvedValue({
				enforced: false,
				manual: false,
				production: false,
			});

			await controller.updateSecuritySettings(req, mock(), dto('all'));

			expect(instanceRedactionEnforcementService.set).toHaveBeenCalledWith({
				enforced: true,
				manual: true,
				production: true,
			});
			expect(eventService.emit).toHaveBeenCalledWith(
				'redaction-enforcement-updated',
				expect.anything(),
			);
			expect(redactionPolicyEvents()).toEqual([
				[
					'instance-policies-updated',
					expect.objectContaining({ settingName: 'data_redaction_enforcement', value: true }),
				],
				[
					'instance-policies-updated',
					expect.objectContaining({
						settingName: 'data_redaction_enforcement_manual',
						value: true,
					}),
				],
				[
					'instance-policies-updated',
					expect.objectContaining({
						settingName: 'data_redaction_enforcement_production',
						value: true,
					}),
				],
			]);
		});

		it('reports production-only floor with manual=false, production=true', async () => {
			instanceRedactionEnforcementService.get.mockResolvedValue({
				enforced: false,
				manual: false,
				production: false,
			});

			await controller.updateSecuritySettings(req, mock(), dto('production'));

			expect(redactionPolicyEvents().map(([, payload]) => payload)).toEqual([
				expect.objectContaining({ settingName: 'data_redaction_enforcement', value: true }),
				expect.objectContaining({ settingName: 'data_redaction_enforcement_manual', value: false }),
				expect.objectContaining({
					settingName: 'data_redaction_enforcement_production',
					value: true,
				}),
			]);
		});

		it('emits nothing when the floor is unchanged', async () => {
			instanceRedactionEnforcementService.get.mockResolvedValue({
				enforced: true,
				manual: false,
				production: true,
			});

			await controller.updateSecuritySettings(req, mock(), dto('production'));

			expect(instanceRedactionEnforcementService.set).not.toHaveBeenCalled();
			expect(redactionPolicyEvents()).toHaveLength(0);
		});

		it('ignores redaction settings when the feature flag is disabled', async () => {
			process.env[N8N_ENV_FEAT_REDACTION_ENFORCEMENT] = 'false';

			await controller.updateSecuritySettings(req, mock(), dto('all'));

			expect(instanceRedactionEnforcementService.get).not.toHaveBeenCalled();
			expect(instanceRedactionEnforcementService.set).not.toHaveBeenCalled();
			expect(redactionPolicyEvents()).toHaveLength(0);
		});
	});
});
