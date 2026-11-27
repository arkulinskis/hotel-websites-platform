"""What the paid plan means in THIS app (Subscriptions.py is the same in every app; this file is the app's own).

    APP_NAME, PLAN_NAME   shown on the offer and on Stripe
    PRICE                 monthly price in USD (per seat when PER_SEAT)
    YEARLY                yearly price in USD, or None for monthly only
    TRIAL_DAYS            free trial before the first charge (your review window)
    PER_SEAT              True: the plan is bought per seat (employees, team members)
    FREE_SEATS            seats anyone may use without a plan (Subscriptions.seats_ok)
    MIN_SEATS             smallest seat count on a paid plan
    FREE / PAID           what everyone gets / what the plan adds (short lines for the offer)
    owner_of(user)        optional: who pays for this person (e.g. the workspace or studio owner); default themselves
Written by tools/payments_rollout.py from APP_MAKER/money/lifetime/plan.json; edit freely afterwards.
"""
APP_NAME = "ArviStay"
PLAN_NAME = "Pro"
PRICE = 29
YEARLY = 290
TRIAL_DAYS = 14
PER_SEAT = False
FREE_SEATS = 0
MIN_SEATS = 1
FREE = [
    "Build and preview the whole site with the hotel's own name and photos",
    "Sites that were already live keep working and publishing",
]
PAID = [
    "Publishing a new site (its link, or your own domain)",
    "Downloading the site to host on your own domain",
    "The direct-booking button and translations on the live site",
]
# Plan (money/lifetime/plan.json): Monthly per hotel site, $29/mo, or $290/yr. One plan per owner account.
