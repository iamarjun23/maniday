# What the AI is told for every photo. LOOK is shared so every stage reads as the same camera on the same street.
LOOK = ('A real, unedited photograph taken from the far side of a quiet residential street in Bangalore, India, '
        'on a full-frame camera with a 32mm lens at eye level. True-to-life colours, natural light, fine real-world '
        'detail and texture, slight lens vignette, not a render, not CGI. No people, no text, no signs, no watermark. ')

STREET = ('An ordinary lived-in Indian street: neighbour houses of different ages in faded cream and ochre paint, '
          'clay-tile and concrete roofs, black water tanks, grilled windows, weather stains, mature rain trees and a '
          'coconut palm, concrete electric poles with sagging overhead wires, a grey tarmac road with worn edges and '
          'a dusty footpath in the foreground. ')

LIGHT = {
    'morning':  'Early morning, soft low sun from the left, long cool shadows, a little haze, pale blue sky.',
    'noon':     'Bright midday sun high overhead, short hard shadows, clear blue sky with a few clouds.',
    'overcast': 'Overcast monsoon afternoon, soft diffused grey light, no shadows, damp ground, heavy grey sky.',
    'golden':   'Golden hour just before sunset, warm low sun raking from the left, long soft shadows, glowing '
                'warm sky fading to pale blue.',
}

VILLA = ('A newly finished modern tropical two-storey villa: crisp white flat-roofed boxes; a tall white fin wall on '
         'the left rising above the roof; tall vertical teak wood louvres beside it running up both floors; upstairs '
         'a recessed balcony with a glass railing and a warm sandstone back wall; on the right a cantilevered white '
         'box frame around a deep terrace with planters and a glass railing and a teak slatted strip at its top; a '
         'continuous white slab band between the floors; large black-framed glass doors; a tall arched entrance in a '
         'white wall with tall carved double teak doors and an arched glass fanlight above; a raised porch reached by '
         'wide grey stone steps with teak nosings; a low grey split-stone front wall with a white cap; lush tropical '
         'planting and two coconut palms; a white rangoli and a lit brass diya at the doorstep.')

STAGE = {
    'plot':     'A freshly cleared house plot of bare red laterite earth between the neighbour houses, the outline of the '
                'house marked with white lime powder lines and timber pegs with string, a few dry weeds.',
    'footings': 'Excavation for the foundation on the red earth plot: square footing pits with heaps of dug red soil '
                'beside them, small concrete footing pads, rusty steel column bars standing up, a sand heap.',
    'plinth':   'The foundation is done: a raised grey concrete plinth with rusty steel column bars standing up in a '
                'grid, aggregate heap, cement bags under a blue plastic tarp, red earth all around.',
    'gf_frame': 'Ground floor reinforced concrete frame just cast: grey concrete columns on the plinth carrying a fresh '
                'concrete slab, the slab still propped underneath by many steel props, plywood shuttering on the slab '
                'edge, rusty bars sticking up from the slab, cement bags under a blue tarp, stacks of red bricks.',
    'gf_walls': 'Ground floor walls built in red clay brick with grey mortar between the grey concrete columns, a tall '
                'arched brick opening for the front door, large window openings without frames, the tall brick fin '
                'wall starting on the left, rusty bars on the slab for the next floor, brick stacks and sand heap.',
    'ff_frame': 'Two-storey reinforced concrete frame with red clay brick walls on both floors, roof slab cast, window '
                'openings without frames, an arched door opening, casuarina wooden pole scaffolding tied with coir '
                'rope across the whole front, sand heap and building debris.',
    'plaster':  'The two-storey house fully plastered in fresh grey cement plaster, patchy and darker where still wet, '
                'window and door openings without frames, the arched entrance opening, casuarina pole scaffolding '
                'still across the front, building debris on the ground.',
    'finished': VILLA,
}
