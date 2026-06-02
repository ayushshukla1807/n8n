import { toExecutionContext } from '../src/execution-context';

describe('toExecutionContext', () => {
	const baseContext = {
		version: 1 as const,
		establishedAt: 1700000000000,
		source: 'manual' as const,
	};

	describe('redaction.source backward compatibility', () => {
		it('parses a redaction object without a source field', () => {
			const parsed = toExecutionContext({
				...baseContext,
				redaction: { version: 1, policy: 'all' },
			});

			expect(parsed.redaction).toEqual({ version: 1, policy: 'all' });
		});

		it('parses a redaction object with source: "workflow"', () => {
			const parsed = toExecutionContext({
				...baseContext,
				redaction: { version: 1, policy: 'non-manual', source: 'workflow' },
			});

			expect(parsed.redaction).toEqual({
				version: 1,
				policy: 'non-manual',
				source: 'workflow',
			});
		});

		it('parses a redaction object with source: "instance"', () => {
			const parsed = toExecutionContext({
				...baseContext,
				redaction: { version: 1, policy: 'all', source: 'instance' },
			});

			expect(parsed.redaction).toEqual({
				version: 1,
				policy: 'all',
				source: 'instance',
			});
		});

		it('rejects an unknown redaction.source value', () => {
			expect(() =>
				toExecutionContext({
					...baseContext,
					redaction: { version: 1, policy: 'all', source: 'project' },
				}),
			).toThrow(/Failed to parse to valid IExecutionContext/);
		});
	});
});
