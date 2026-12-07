/**
 * Tools & permissions: switch individual AI tools on or off.
 */
import { Notice, SearchControl, ToggleControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { api } from '../api';
import { Badge, ScreenHeader, Segmented, Skeleton } from '../components';

const settings = window.viagentSettings;
const TASKS = 'tasks';

const FILTERS = [
	{ value: 'all', label: __( 'All', 'viagent' ) },
	{ value: 'on', label: __( 'On', 'viagent' ) },
	{ value: 'off', label: __( 'Off', 'viagent' ) },
];

function toolMeta( tool ) {
	const level =
		tool.level === 'read'
			? __( 'For every connection', 'viagent' )
			: sprintf(
					/* translators: %s: access level */
					__( 'Needs “%s” access', 'viagent' ),
					settings.levels[ tool.level ]
				);
	return tool.source
		? sprintf(
				/* translators: 1: who can use it, 2: plugin namespace */
				__( '%1$s, added by %2$s', 'viagent' ),
				level,
				tool.source
			)
		: level;
}

/**
 * Tools and ready-made tasks in one shape, so they share a list.
 *
 * @param {Object[]} groups  Tool groups from the API.
 * @param {Object[]} prompts Ready-made tasks from the API.
 * @return {Object[]} Groups of { id, name, label, text, meta, enabled, … }.
 */
function toGroups( groups, prompts ) {
	const list = groups.map( ( group ) => ( {
		slug: group.slug,
		label: group.label,
		description: group.description,
		items: group.tools.map( ( tool ) => ( {
			id: tool.ability,
			name: tool.tool,
			label: tool.label,
			text: tool.summary,
			title: tool.description,
			meta: toolMeta( tool ),
			writes: ! tool.readonly,
			deletes: tool.destructive,
			enabled: tool.enabled,
		} ) ),
	} ) );
	if ( prompts.length ) {
		list.push( {
			slug: TASKS,
			label: __( 'Ready-made tasks', 'viagent' ),
			description: __(
				'Shortcuts your AI app can offer in its “+” or / menu. Each appears only when the connection has the tools it needs.',
				'viagent'
			),
			items: prompts.map( ( prompt ) => ( {
				id: prompt.name,
				name: prompt.name,
				label: prompt.title,
				text: prompt.description,
				meta: prompt.available
					? ''
					: __( 'Needs tools that are off or missing', 'viagent' ),
				enabled: prompt.enabled,
			} ) ),
		} );
	}
	return list;
}

function ToolRow( { item, onToggle } ) {
	return (
		<li className={ `viagent-tool ${ item.enabled ? '' : 'is-off' }` }>
			<div>
				<strong>
					{ item.label }
					{ item.deletes && (
						<Badge tone="stop">
							{ __( 'Can delete', 'viagent' ) }
						</Badge>
					) }
					{ item.writes && ! item.deletes && (
						<Badge>{ __( 'Makes changes', 'viagent' ) }</Badge>
					) }
				</strong>
				<span>{ item.text }</span>
				<span className="viagent-tool__meta">
					<code title={ item.title }>{ item.name }</code>
					{ item.meta }
				</span>
			</div>
			<ToggleControl
				__nextHasNoMarginBottom
				label={
					<span className="screen-reader-text">
						{ sprintf(
							/* translators: %s: tool name */
							__( 'Enable %s', 'viagent' ),
							item.label
						) }
					</span>
				}
				checked={ item.enabled }
				onChange={ onToggle }
			/>
		</li>
	);
}

export default function Tools() {
	const [ groups, setGroups ] = useState( null );
	const [ error, setError ] = useState( null );
	const [ search, setSearch ] = useState( '' );
	const [ show, setShow ] = useState( 'all' );
	const [ selected, setSelected ] = useState( null );

	useEffect( () => {
		Promise.all( [ api.listTools(), api.listPrompts().catch( () => [] ) ] )
			.then( ( [ tools, prompts ] ) =>
				setGroups( toGroups( tools, prompts ) )
			)
			.catch( ( e ) => setError( e.message ) );
	}, [] );

	const setEnabled = ( slug, id, enabled ) =>
		setGroups( ( current ) =>
			current.map( ( group ) =>
				group.slug !== slug
					? group
					: {
							...group,
							items: group.items.map( ( item ) =>
								item.id === id ? { ...item, enabled } : item
							),
						}
			)
		);

	const toggle = async ( slug, id, enabled ) => {
		setEnabled( slug, id, enabled );
		try {
			await ( slug === TASKS
				? api.togglePrompt( id, enabled )
				: api.toggleTool( id, enabled ) );
		} catch ( e ) {
			setEnabled( slug, id, ! enabled );
			setError( e.message );
		}
	};

	const needle = search.trim().toLowerCase();
	const filtering = needle !== '' || show !== 'all';
	const matches = ( item ) =>
		( show === 'all' || item.enabled === ( show === 'on' ) ) &&
		`${ item.label } ${ item.text } ${ item.name }`
			.toLowerCase()
			.includes( needle );

	const current = selected || groups?.[ 0 ]?.slug;
	const visible = ( groups || [] )
		.filter( ( group ) => filtering || group.slug === current )
		.map( ( group ) => ( {
			...group,
			items: group.items.filter( matches ),
		} ) )
		.filter( ( group ) => group.items.length > 0 );

	return (
		<>
			<ScreenHeader
				title={ __( 'Tools & permissions', 'viagent' ) }
				description={ __(
					'Tools are the actions AI apps can take. Each connection only gets the tools its access level allows. Switch one off to hide it from every app.',
					'viagent'
				) }
			/>

			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }

			{ ! groups && ! error && (
				<section className="viagent-panel">
					<Skeleton rows={ 6 } />
				</section>
			) }

			{ groups && (
				<div className="viagent-tools">
					<nav aria-label={ __( 'Tool groups', 'viagent' ) }>
						{ groups.map( ( group ) => (
							<button
								key={ group.slug }
								type="button"
								aria-current={
									! filtering && group.slug === current
										? 'true'
										: undefined
								}
								onClick={ () => {
									setSelected( group.slug );
									setSearch( '' );
									setShow( 'all' );
								} }
							>
								{ group.label }
								<span>
									{ sprintf(
										/* translators: 1: enabled tools, 2: total tools */
										__( '%1$d of %2$d', 'viagent' ),
										group.items.filter(
											( item ) => item.enabled
										).length,
										group.items.length
									) }
								</span>
							</button>
						) ) }
					</nav>

					<div className="viagent-tools__main">
						<div className="viagent-tools__filter">
							<SearchControl
								__nextHasNoMarginBottom
								label={ __( 'Search tools', 'viagent' ) }
								placeholder={ __(
									'Search all tools, e.g. “media” or “comment”',
									'viagent'
								) }
								value={ search }
								onChange={ setSearch }
							/>
							<Segmented
								label={ __( 'Show', 'viagent' ) }
								value={ show }
								options={ FILTERS }
								onChange={ setShow }
							/>
						</div>

						{ visible.length === 0 && (
							<section className="viagent-panel viagent-empty">
								<p>
									{ __(
										'No tools match. Try another word or show all tools.',
										'viagent'
									) }
								</p>
							</section>
						) }

						{ visible.map( ( group ) => (
							<section
								key={ group.slug }
								className="viagent-panel"
							>
								<div className="viagent-panel__header">
									<div>
										<h3>{ group.label }</h3>
										<p className="viagent-muted">
											{ group.description }
										</p>
									</div>
								</div>
								<ul>
									{ group.items.map( ( item ) => (
										<ToolRow
											key={ item.id }
											item={ item }
											onToggle={ ( enabled ) =>
												toggle(
													group.slug,
													item.id,
													enabled
												)
											}
										/>
									) ) }
								</ul>
							</section>
						) ) }
					</div>
				</div>
			) }
		</>
	);
}
