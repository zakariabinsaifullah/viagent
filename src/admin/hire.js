/**
 * Hire the developer: pick what you need, get a message ready to send.
 * Plain links only. Nothing is loaded from or sent to devzakaria.com unless
 * someone clicks, and the message travels by clipboard, never in the URL.
 */
import { Button } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { external } from '@wordpress/icons';

import { useToast } from './components';

const settings = window.viagentSettings;
const SITE = 'https://devzakaria.com';

/**
 * `need` completes "I need help with…". `query` preselects a package on the
 * contact form where there is one.
 */
const NEEDS = [
	{
		id: 'plugin',
		label: __( 'A custom plugin', 'viagent' ),
		need: __( 'a custom plugin', 'viagent' ),
		ask: __( 'It should let me:', 'viagent' ),
	},
	{
		id: 'blocks',
		label: __( 'Blocks or a theme', 'viagent' ),
		need: __( 'custom blocks or a block theme', 'viagent' ),
		ask: __( 'The design or an example I like:', 'viagent' ),
		query: '?package=block-pack',
	},
	{
		id: 'store',
		label: __( 'My online store', 'viagent' ),
		need: __( 'my online store', 'viagent' ),
		ask: __( 'What I want to add or fix:', 'viagent' ),
	},
	{
		id: 'speed',
		label: __( 'A faster site', 'viagent' ),
		need: __( 'making my site faster', 'viagent' ),
		ask: __( 'The slowest pages are:', 'viagent' ),
		query: '?package=wp-speed',
	},
	{
		id: 'care',
		label: __( 'Ongoing care', 'viagent' ),
		need: __( 'looking after my site every month', 'viagent' ),
		ask: __( 'What I’d like taken care of:', 'viagent' ),
		query: '?package=care-plan',
	},
	{
		id: 'app',
		label: __( 'A web or mobile app', 'viagent' ),
		need: __( 'a web or mobile app', 'viagent' ),
		ask: __( 'The idea in one sentence:', 'viagent' ),
	},
];

function draft( { need, ask } ) {
	return [
		__( 'Hi Zakaria,', 'viagent' ),
		sprintf(
			/* translators: 1: site name, 2: what they need, e.g. "a custom plugin" */
			__( 'I run %1$s and need help with %2$s.', 'viagent' ),
			settings.siteName,
			need
		),
		`${ ask } `,
	].join( '\n\n' );
}

export default function Hire() {
	const [ selected, setSelected ] = useState( NEEDS[ 0 ] );
	// Set once someone edits the message, so picking again never wipes it.
	const [ edited, setEdited ] = useState( null );
	const toast = useToast();
	const id = useId();

	const message = edited ?? draft( selected );
	const ref = useCopyToClipboard( message, () =>
		toast(
			__( 'Message copied. Paste it into the contact form.', 'viagent' )
		)
	);

	return (
		<section className="viagent-hire" aria-labelledby={ `${ id }title` }>
			<div className="viagent-hire__pitch">
				<h2 id={ `${ id }title` }>
					{ __( 'Need something built?', 'viagent' ) }
				</h2>
				<p>
					{ __(
						'I’m Zakaria, the developer of Viagent. I’ve built 750+ websites, plus plugins and apps, since 2017. What do you need?',
						'viagent'
					) }
				</p>
				<fieldset>
					<legend className="screen-reader-text">
						{ __( 'What do you need?', 'viagent' ) }
					</legend>
					{ NEEDS.map( ( item ) => (
						<label key={ item.id } htmlFor={ id + item.id }>
							<input
								type="radio"
								id={ id + item.id }
								name={ id }
								checked={ selected.id === item.id }
								onChange={ () => setSelected( item ) }
							/>
							<span>{ item.label }</span>
						</label>
					) ) }
				</fieldset>
				<a href={ SITE } target="_blank" rel="noopener noreferrer">
					{ __( 'See my work at devzakaria.com', 'viagent' ) }
					<span className="screen-reader-text">
						{ __( '(opens in a new tab)', 'viagent' ) }
					</span>
				</a>
			</div>

			<div className="viagent-hire__letter">
				<div className="viagent-hire__to">
					<label htmlFor={ `${ id }message` }>
						{ __( 'Your message', 'viagent' ) }
					</label>
					{ edited !== null && (
						<Button
							variant="link"
							onClick={ () => setEdited( null ) }
						>
							{ __( 'Start over', 'viagent' ) }
						</Button>
					) }
				</div>
				<textarea
					id={ `${ id }message` }
					rows="7"
					value={ message }
					onChange={ ( event ) => setEdited( event.target.value ) }
				/>
				<div className="viagent-hire__send">
					<Button
						__next40pxDefaultSize
						ref={ ref }
						variant="primary"
						icon={ external }
						iconPosition="right"
						href={ `${ SITE }/contact${ selected.query || '' }#contact-form` }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Copy and open contact form', 'viagent' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						href={ `${ SITE }/contact#book` }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Book a 20-minute call', 'viagent' ) }
					</Button>
				</div>
			</div>
		</section>
	);
}
